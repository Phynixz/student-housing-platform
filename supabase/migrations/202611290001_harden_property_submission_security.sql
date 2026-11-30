-- NOT READY TO APPLY: validate with an isolated Supabase database before use.
-- This migration tightens ownership checks and prevents incomplete proposals
-- from entering the agency review queue.

drop policy if exists "providers can manage own room types"
  on public.room_types;
create policy "providers can read own room types"
on public.room_types
for select
to authenticated
using (
  exists (
    select 1
    from public.properties property
    where property.id = room_types.property_id
      and property.provider_id = (select private.current_provider_id())
  )
);

drop policy if exists "providers can manage own property fees"
  on public.property_fees;
create policy "providers can read own property fees"
on public.property_fees
for select
to authenticated
using (
  exists (
    select 1
    from public.room_types room_type
    join public.properties property on property.id = room_type.property_id
    where room_type.id = property_fees.room_type_id
      and property.provider_id = (select private.current_provider_id())
  )
);

revoke insert, update, delete on public.room_types, public.property_fees
  from public, anon, authenticated;
grant select, insert, update, delete on public.room_types, public.property_fees
  to service_role;

revoke execute on function public.create_property_draft(
  uuid, text, text, text, text, text, text, numeric, integer, integer, jsonb, uuid[]
) from public, anon, authenticated;
revoke execute on function public.update_property_draft(
  uuid, uuid, text, text, text, text, text, numeric, integer, integer, jsonb, uuid[]
) from public, anon, authenticated;

drop policy if exists "providers can read own property detail submissions"
  on public.property_detail_submissions;
create policy "providers can read own property detail submissions"
on public.property_detail_submissions
for select
to authenticated
using (
  provider_id = (select private.current_provider_id())
  and exists (
    select 1
    from public.properties property
    join public.providers provider on provider.id = property.provider_id
    where property.id = property_detail_submissions.property_id
      and property.provider_id = property_detail_submissions.provider_id
      and provider.id = (select private.current_provider_id())
      and provider.provider_type in ('landlord', 'property_manager')
  )
);

drop policy if exists "landlords read own staged detail photos"
  on storage.objects;
create policy "landlords read own staged detail photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'property-detail-staging'
  and array_length(storage.foldername(name), 1) = 2
  and exists (
    select 1
    from public.property_detail_submissions submission
    join public.properties property on property.id = submission.property_id
    join public.providers provider on provider.id = submission.provider_id
    where property.id::text = (storage.foldername(name))[1]
      and submission.id::text = (storage.foldername(name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
      and provider.provider_type in ('landlord', 'property_manager')
  )
);

drop policy if exists "landlords upload own staged detail photos"
  on storage.objects;
create policy "landlords upload own staged detail photos"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'property-detail-staging'
  and array_length(storage.foldername(name), 1) = 2
  and exists (
    select 1
    from public.property_detail_submissions submission
    join public.properties property on property.id = submission.property_id
    join public.providers provider on provider.id = submission.provider_id
    where property.id::text = (storage.foldername(name))[1]
      and submission.id::text = (storage.foldername(name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
      and provider.provider_type in ('landlord', 'property_manager')
      and submission.status in ('draft', 'changes_requested')
  )
);

create or replace function public.require_property_detail_proposal_before_submission()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if new.status = 'pending_review' then
    if tg_op = 'UPDATE' then
      if old.status = 'pending_review' then
        return new;
      end if;
    end if;

    if length(btrim(coalesce(new.proposed_room_type_name, ''))) < 2
       or length(btrim(new.proposed_room_type_name)) > 120
       or new.proposed_annual_rent is null
       or new.proposed_annual_rent <= 0 then
      raise exception 'A valid room type and positive annual rent proposal are required before review.';
    end if;

    if jsonb_typeof(new.proposed_required_fees) is distinct from 'array' then
      raise exception 'Required fee proposals must be a list.';
    end if;

    if jsonb_array_length(new.proposed_required_fees) > 20 then
      raise exception 'Submit no more than 20 required fee proposals.';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(new.proposed_required_fees)
        as fee(label text, amount numeric, required boolean)
      where nullif(btrim(coalesce(fee.label, '')), '') is null
         or length(btrim(fee.label)) > 120
         or fee.amount is null
         or fee.amount < 0
         or fee.required is distinct from true
    ) then
      raise exception 'Each required fee needs a name and a nonnegative amount.';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public.require_property_detail_proposal_before_submission()
  from public, anon, authenticated;

drop trigger if exists property_detail_submissions_require_proposal
  on public.property_detail_submissions;
create trigger property_detail_submissions_require_proposal
before insert or update of status on public.property_detail_submissions
for each row
execute function public.require_property_detail_proposal_before_submission();

create or replace function public.review_property_details(
  p_submission_id uuid,
  p_decision text,
  p_notes text,
  p_reviewer_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_property_id uuid;
  v_description text;
  v_amenity_ids uuid[];
  v_photo_paths text[];
  v_room_type_name text;
  v_annual_rent numeric(12, 2);
  v_required_fees jsonb;
  v_room_type_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Agency review access is required.';
  end if;

  if p_decision is null or p_decision not in ('approved', 'changes_requested', 'rejected') then
    raise exception 'Choose a supported review decision.';
  end if;

  if p_reviewer_email is null or length(btrim(p_reviewer_email)) = 0 then
    raise exception 'A reviewer identity is required.';
  end if;

  if length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Feedback must be 2,000 characters or fewer.';
  end if;

  if p_decision in ('changes_requested', 'rejected')
     and length(btrim(coalesce(p_notes, ''))) < 5 then
    raise exception 'Add a reason before returning or rejecting the submission.';
  end if;

  select submission.property_id into v_property_id
  from public.property_detail_submissions submission
  where submission.id = p_submission_id;
  if v_property_id is null then
    raise exception 'This property details submission was not found.';
  end if;
  perform 1 from public.properties where id = v_property_id for update;

  update public.property_detail_submissions submission
  set
    status = p_decision,
    feedback = nullif(btrim(coalesce(p_notes, '')), ''),
    reviewed_at = now(),
    photos_published_at = case
      when p_decision = 'approved' and cardinality(submission.photo_paths) = 0 then now()
      else null
    end
  where submission.id = p_submission_id
    and submission.status = 'pending_review'
  returning
    submission.property_id,
    submission.description,
    submission.amenity_ids,
    submission.photo_paths,
    submission.proposed_room_type_name,
    submission.proposed_annual_rent,
    submission.proposed_required_fees
  into
    v_property_id,
    v_description,
    v_amenity_ids,
    v_photo_paths,
    v_room_type_name,
    v_annual_rent,
    v_required_fees;

  if v_property_id is null then
    raise exception 'This property details submission is no longer awaiting review.';
  end if;

  if p_decision = 'approved' then
    if length(btrim(coalesce(v_room_type_name, ''))) < 2
       or length(btrim(v_room_type_name)) > 120
       or v_annual_rent is null
       or v_annual_rent <= 0 then
      raise exception 'A valid room type and positive annual rent proposal are required before approval.';
    end if;

    if jsonb_typeof(v_required_fees) is distinct from 'array' then
      raise exception 'Required fee proposals must be a list.';
    end if;

    if jsonb_array_length(v_required_fees) > 20 then
      raise exception 'Submit no more than 20 required fee proposals.';
    end if;

    if exists (
      select 1
      from jsonb_to_recordset(v_required_fees)
        as fee(label text, amount numeric, required boolean)
      where nullif(btrim(coalesce(fee.label, '')), '') is null
         or length(btrim(fee.label)) > 120
         or fee.amount is null
         or fee.amount < 0
         or fee.required is distinct from true
    ) then
      raise exception 'Each required fee needs a name and a nonnegative amount.';
    end if;

    if cardinality(coalesce(v_photo_paths, '{}'::text[])) > 0 and (
      select count(distinct selected.storage_path)
      from unnest(v_photo_paths) as selected(storage_path)
      join storage.objects object
        on object.bucket_id = 'property-detail-staging'
        and object.name = selected.storage_path
      where split_part(selected.storage_path, '/', 1) = v_property_id::text
        and split_part(selected.storage_path, '/', 2) = p_submission_id::text
        and array_length(string_to_array(selected.storage_path, '/'), 1) = 3
    ) <> cardinality(v_photo_paths) then
      raise exception 'One or more submitted property photos are no longer available.';
    end if;

    if (
      select count(*)
      from public.property_images image
      where image.property_id = v_property_id
    ) + cardinality(coalesce(v_photo_paths, '{}'::text[])) > 8 then
      raise exception 'The property already has the maximum number of photos.';
    end if;

    update public.properties
    set description = v_description
    where id = v_property_id;

    delete from public.property_amenities
    where property_id = v_property_id;

    insert into public.property_amenities (property_id, amenity_id)
    select v_property_id, selected.amenity_id
    from unnest(coalesce(v_amenity_ids, '{}'::uuid[])) as selected(amenity_id)
    on conflict do nothing;

    select room_type.id into v_room_type_id
    from public.room_types room_type
    where room_type.property_id = v_property_id
    order by
      case when lower(room_type.name) = lower(btrim(v_room_type_name)) then 0 else 1 end,
      room_type.created_at,
      room_type.id
    limit 1
    for update;

    if v_room_type_id is null then
      insert into public.room_types (property_id, name, annual_rent)
      values (v_property_id, btrim(v_room_type_name), v_annual_rent)
      returning id into v_room_type_id;
    else
      -- Only proposal-controlled fields change; agency-managed inventory is preserved.
      update public.room_types
      set name = btrim(v_room_type_name),
          annual_rent = v_annual_rent
      where id = v_room_type_id;
    end if;

    delete from public.property_fees
    where room_type_id = v_room_type_id;

    insert into public.property_fees (room_type_id, label, amount, required)
    select
      v_room_type_id,
      btrim(fee.label),
      fee.amount,
      true
    from jsonb_to_recordset(v_required_fees)
      as fee(label text, amount numeric, required boolean);
  end if;

  insert into public.property_detail_review_events (
    submission_id,
    property_id,
    reviewer_email,
    decision,
    notes
  )
  values (
    p_submission_id,
    v_property_id,
    btrim(p_reviewer_email),
    p_decision,
    nullif(btrim(coalesce(p_notes, '')), '')
  );

  return v_property_id;
end;
$function$;
