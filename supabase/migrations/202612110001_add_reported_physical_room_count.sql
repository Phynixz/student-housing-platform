-- Store a landlord-reported property count for agency review only.
-- This does not create or modify physical-room inventory.

alter table public.property_detail_submissions
  add column if not exists reported_physical_room_count integer;

do $block$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.property_detail_submissions'::regclass
      and conname = 'property_detail_submissions_reported_physical_room_count_positive'
  ) then
    alter table public.property_detail_submissions
      add constraint property_detail_submissions_reported_physical_room_count_positive
      check (
        reported_physical_room_count is null
        or reported_physical_room_count > 0
      );
  end if;
end;
$block$;

drop function if exists public.create_property_application_draft(
  uuid, text, text, text, text, text, text, numeric, jsonb, uuid[]
);
drop function if exists public.save_property_details_draft_with_proposal(
  uuid, uuid, text, text, text, text, text, uuid[], text[], text, numeric, jsonb
);

create or replace function public.save_property_details_draft_with_proposal(
  p_property_id uuid,
  p_submission_id uuid,
  p_description text,
  p_facility_notes text,
  p_security_details text,
  p_utility_details text,
  p_connectivity_details text,
  p_amenity_ids uuid[],
  p_photo_paths text[],
  p_room_type_name text,
  p_annual_rent numeric,
  p_required_fees jsonb,
  p_reported_physical_room_count integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_submission_id uuid;
begin
  if p_reported_physical_room_count is null
     or p_reported_physical_room_count <= 0 then
    raise exception 'Enter a positive total physical-room count for agency review.';
  end if;

  if length(btrim(coalesce(p_room_type_name, ''))) < 2
     or length(btrim(coalesce(p_room_type_name, ''))) > 120 then
    raise exception 'Enter a room type name between 2 and 120 characters.';
  end if;

  if p_annual_rent is null or p_annual_rent <= 0 then
    raise exception 'The proposed annual rent must be greater than zero.';
  end if;

  if jsonb_typeof(coalesce(p_required_fees, '[]'::jsonb)) is distinct from 'array' then
    raise exception 'Required fee proposals must be a list.';
  end if;

  if jsonb_array_length(coalesce(p_required_fees, '[]'::jsonb)) > 20 then
    raise exception 'Submit no more than 20 required fee proposals.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_required_fees, '[]'::jsonb))
      as fee(label text, amount numeric, required boolean)
    where nullif(btrim(coalesce(fee.label, '')), '') is null
       or length(btrim(fee.label)) > 120
       or fee.amount is null
       or fee.amount < 0
       or fee.required is distinct from true
  ) then
    raise exception 'Each required fee needs a name and a nonnegative amount.';
  end if;

  v_submission_id := public.save_property_details_draft(
    p_property_id,
    p_submission_id,
    p_description,
    p_facility_notes,
    p_security_details,
    p_utility_details,
    p_connectivity_details,
    p_amenity_ids,
    p_photo_paths
  );

  update public.property_detail_submissions submission
  set
    reported_physical_room_count = p_reported_physical_room_count,
    proposed_room_type_name = btrim(p_room_type_name),
    proposed_annual_rent = p_annual_rent,
    proposed_required_fees = coalesce(p_required_fees, '[]'::jsonb)
  where submission.id = v_submission_id
    and submission.provider_id = (select private.current_provider_id())
    and submission.status in ('draft', 'changes_requested');

  if not found then
    raise exception 'This property submission is no longer editable.';
  end if;

  return v_submission_id;
end;
$function$;

revoke execute on function public.save_property_details_draft_with_proposal(
  uuid, uuid, text, text, text, text, text, uuid[], text[], text, numeric, jsonb, integer
) from public, anon;
grant execute on function public.save_property_details_draft_with_proposal(
  uuid, uuid, text, text, text, text, text, uuid[], text[], text, numeric, jsonb, integer
) to authenticated;

create or replace function public.create_property_application_draft(
  p_university_id uuid,
  p_name text,
  p_slug text,
  p_description text,
  p_area text,
  p_distance_label text,
  p_room_type_name text,
  p_annual_rent numeric,
  p_required_fees jsonb,
  p_amenity_ids uuid[],
  p_reported_physical_room_count integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_provider_id uuid;
  v_property_id uuid;
begin
  v_provider_id := (select private.current_provider_id());

  if v_provider_id is null or not exists (
    select 1
    from public.providers provider
    where provider.id = v_provider_id
      and provider.provider_type in ('landlord', 'property_manager')
  ) then
    raise exception 'A landlord account is required.';
  end if;

  if p_reported_physical_room_count is null
     or p_reported_physical_room_count <= 0 then
    raise exception 'Enter a positive total physical-room count for agency review.';
  end if;

  if length(btrim(coalesce(p_name, ''))) < 3
     or length(btrim(p_name)) > 120
     or length(btrim(coalesce(p_slug, ''))) = 0
     or length(btrim(coalesce(p_area, ''))) < 2
     or length(btrim(p_area)) > 160
     or length(coalesce(p_description, '')) > 4000
     or length(coalesce(p_distance_label, '')) > 160 then
    raise exception 'Check the property name, area, description, and location note.';
  end if;

  insert into public.properties (
    provider_id,
    university_id,
    name,
    slug,
    description,
    area,
    distance_label,
    publication_status,
    verification_status
  )
  values (
    v_provider_id,
    p_university_id,
    btrim(p_name),
    btrim(p_slug),
    coalesce(p_description, ''),
    btrim(p_area),
    nullif(btrim(coalesce(p_distance_label, '')), ''),
    'draft',
    'unverified'
  )
  returning id into v_property_id;

  perform public.save_property_details_draft_with_proposal(
    v_property_id,
    null,
    coalesce(p_description, ''),
    '',
    '',
    '',
    '',
    coalesce(p_amenity_ids, '{}'::uuid[]),
    '{}'::text[],
    p_room_type_name,
    p_annual_rent,
    coalesce(p_required_fees, '[]'::jsonb),
    p_reported_physical_room_count
  );

  return v_property_id;
end;
$function$;

revoke execute on function public.create_property_application_draft(
  uuid, text, text, text, text, text, text, numeric, jsonb, uuid[], integer
) from public, anon;
grant execute on function public.create_property_application_draft(
  uuid, text, text, text, text, text, text, numeric, jsonb, uuid[], integer
) to authenticated;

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

    if new.reported_physical_room_count is null
       or new.reported_physical_room_count <= 0 then
      raise exception 'A positive landlord-reported physical-room count is required before review.';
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
