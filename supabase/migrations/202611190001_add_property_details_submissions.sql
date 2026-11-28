-- NOT READY TO APPLY: storage publication and RLS boundaries require isolated
-- testing and reconciliation with all existing policies.
-- Rollback must preserve submissions, review events, and stored files; capture
-- existing policy definitions before applying and restore them deliberately.
create table if not exists public.property_detail_submissions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete restrict,
  description text not null default '',
  facility_notes text not null default '',
  security_details text not null default '',
  utility_details text not null default '',
  connectivity_details text not null default '',
  amenity_ids uuid[] not null default '{}',
  photo_paths text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'changes_requested', 'approved', 'rejected')),
  feedback text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  photos_published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(amenity_ids) <= 100),
  check (cardinality(photo_paths) <= 8)
);

create unique index if not exists property_detail_submissions_one_active_per_property_idx
  on public.property_detail_submissions(property_id)
  where status in ('draft', 'pending_review', 'changes_requested');

create index if not exists property_detail_submissions_review_queue_idx
  on public.property_detail_submissions(status, submitted_at)
  where status = 'pending_review';

create index if not exists property_detail_submissions_provider_idx
  on public.property_detail_submissions(provider_id, property_id, updated_at desc);

create table if not exists public.property_detail_review_events (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.property_detail_submissions(id) on delete restrict,
  property_id uuid not null references public.properties(id) on delete restrict,
  reviewer_email text not null,
  decision text not null check (decision in ('approved', 'changes_requested', 'rejected')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists property_detail_review_events_submission_idx
  on public.property_detail_review_events(submission_id, created_at desc);

drop trigger if exists property_detail_submissions_set_updated_at
  on public.property_detail_submissions;
create trigger property_detail_submissions_set_updated_at
before update on public.property_detail_submissions
for each row execute function public.set_updated_at();

alter table public.property_detail_submissions enable row level security;
alter table public.property_detail_review_events enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-detail-staging',
  'property-detail-staging',
  false,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

do $block$
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'property-detail-staging'
      and public = false
      and file_size_limit = 4194304
      and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
  ) then
    raise exception 'The property-detail-staging bucket has incompatible settings.';
  end if;
end;
$block$;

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
    where property.id::text = (storage.foldername(name))[1]
      and submission.id::text = (storage.foldername(name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
  )
);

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
    where property.id::text = (storage.foldername(name))[1]
      and submission.id::text = (storage.foldername(name))[2]
      and submission.provider_id = (select private.current_provider_id())
      and property.provider_id = submission.provider_id
      and submission.status in ('draft', 'changes_requested')
  )
);

create policy "providers can read own property detail submissions"
on public.property_detail_submissions
for select
to authenticated
using (provider_id = (select private.current_provider_id()));

create policy "admins can manage property detail submissions"
on public.property_detail_submissions
for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "admins can read property detail review events"
on public.property_detail_review_events
for select
to authenticated
using ((select private.is_admin()));

revoke all on public.property_detail_submissions from anon, authenticated;
grant select on public.property_detail_submissions to authenticated;
grant select on public.property_detail_review_events to authenticated;

create or replace view public.approved_property_details
with (security_barrier = true)
as
select distinct on (submission.property_id)
  submission.property_id,
  submission.description,
  submission.facility_notes,
  submission.security_details,
  submission.utility_details,
  submission.connectivity_details,
  submission.reviewed_at
from public.property_detail_submissions submission
join public.properties property on property.id = submission.property_id
where submission.status = 'approved'
  and property.publication_status = 'published'
  and property.verification_status = 'verified'
order by submission.property_id, submission.reviewed_at desc nulls last;

grant select on public.approved_property_details to anon, authenticated;

create or replace function public.save_property_details_draft(
  p_property_id uuid,
  p_submission_id uuid,
  p_description text,
  p_facility_notes text,
  p_security_details text,
  p_utility_details text,
  p_connectivity_details text,
  p_amenity_ids uuid[],
  p_photo_paths text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_provider_id uuid;
  v_submission_id uuid;
  v_status text;
  v_amenity_count integer;
  v_photo_count integer;
  v_property_image_count integer;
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

  perform 1
  from public.properties property
  where property.id = p_property_id
    and property.provider_id = v_provider_id
  for update;
  if not found then
    raise exception 'The property does not belong to this landlord account.';
  end if;

  if exists (
    select 1 from public.property_detail_submissions submission
    where submission.property_id = p_property_id
      and submission.status = 'approved'
      and submission.photos_published_at is null
      and cardinality(submission.photo_paths) > 0
  ) then
    raise exception 'An approved submission is still awaiting photo publication.';
  end if;

  if length(coalesce(p_description, '')) > 4000
     or length(coalesce(p_facility_notes, '')) > 4000
     or length(coalesce(p_security_details, '')) > 2000
     or length(coalesce(p_utility_details, '')) > 2000
     or length(coalesce(p_connectivity_details, '')) > 2000 then
    raise exception 'One or more property details exceed the allowed length.';
  end if;

  select count(distinct selected.amenity_id)::integer
    into v_amenity_count
  from unnest(coalesce(p_amenity_ids, '{}'::uuid[])) as selected(amenity_id)
  join public.amenities amenity on amenity.id = selected.amenity_id;

  if v_amenity_count <> cardinality(coalesce(p_amenity_ids, '{}'::uuid[])) then
    raise exception 'One or more selected amenities are unavailable.';
  end if;

  select count(distinct selected.storage_path)::integer
    into v_photo_count
  from unnest(coalesce(p_photo_paths, '{}'::text[])) as selected(storage_path)
  join storage.objects object
    on object.bucket_id = 'property-detail-staging'
    and object.name = selected.storage_path
  where split_part(selected.storage_path, '/', 1) = p_property_id::text
    and split_part(selected.storage_path, '/', 2) = p_submission_id::text
    and array_length(string_to_array(selected.storage_path, '/'), 1) = 3;

  if v_photo_count <> cardinality(coalesce(p_photo_paths, '{}'::text[])) then
    raise exception 'One or more property photos are unavailable.';
  end if;

  select count(*)::integer
    into v_property_image_count
  from public.property_images image
  where image.property_id = p_property_id;

  if v_property_image_count + cardinality(coalesce(p_photo_paths, '{}'::text[])) > 8 then
    raise exception 'A property can have no more than eight photos.';
  end if;

  if p_submission_id is not null then
    select submission.id, submission.status
      into v_submission_id, v_status
    from public.property_detail_submissions submission
    where submission.id = p_submission_id
      and submission.property_id = p_property_id
      and submission.provider_id = v_provider_id
    for update;

    if v_submission_id is null then
      raise exception 'The property details draft could not be found.';
    end if;

    if v_status not in ('draft', 'changes_requested') then
      raise exception 'This property details submission is not editable.';
    end if;
  else
    select submission.id, submission.status
      into v_submission_id, v_status
    from public.property_detail_submissions submission
    where submission.property_id = p_property_id
      and submission.provider_id = v_provider_id
      and submission.status in ('draft', 'changes_requested')
    order by submission.updated_at desc
    limit 1
    for update;
  end if;

  if v_submission_id is null then
    insert into public.property_detail_submissions (
      property_id,
      provider_id,
      description,
      facility_notes,
      security_details,
      utility_details,
      connectivity_details,
      amenity_ids,
      photo_paths
    )
    values (
      p_property_id,
      v_provider_id,
      coalesce(p_description, ''),
      coalesce(p_facility_notes, ''),
      coalesce(p_security_details, ''),
      coalesce(p_utility_details, ''),
      coalesce(p_connectivity_details, ''),
      coalesce(p_amenity_ids, '{}'::uuid[]),
      coalesce(p_photo_paths, '{}'::text[])
    )
    returning id into v_submission_id;
  else
    update public.property_detail_submissions
    set
      description = coalesce(p_description, ''),
      facility_notes = coalesce(p_facility_notes, ''),
      security_details = coalesce(p_security_details, ''),
      utility_details = coalesce(p_utility_details, ''),
      connectivity_details = coalesce(p_connectivity_details, ''),
      amenity_ids = coalesce(p_amenity_ids, '{}'::uuid[]),
      photo_paths = coalesce(p_photo_paths, '{}'::text[])
    where id = v_submission_id;
  end if;

  return v_submission_id;
end;
$function$;

create or replace function public.submit_property_details(p_submission_id uuid)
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

  update public.property_detail_submissions submission
  set
    status = 'pending_review',
    feedback = null,
    submitted_at = now(),
    reviewed_at = null
  where submission.id = p_submission_id
    and submission.provider_id = v_provider_id
    and submission.status in ('draft', 'changes_requested')
  returning submission.property_id into v_property_id;

  if v_property_id is null then
    raise exception 'Only an editable property details draft can be submitted.';
  end if;

  return v_property_id;
end;
$function$;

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
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Agency review access is required.';
  end if;

  if p_decision not in ('approved', 'changes_requested', 'rejected') then
    raise exception 'Choose a supported review decision.';
  end if;

  if p_reviewer_email is null or length(btrim(p_reviewer_email)) = 0 then
    raise exception 'A reviewer identity is required.';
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
    submission.photo_paths
  into v_property_id, v_description, v_amenity_ids, v_photo_paths;

  if v_property_id is null then
    raise exception 'This property details submission is no longer awaiting review.';
  end if;

  if p_decision = 'approved' then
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

create or replace function public.finish_property_detail_photo_publication(p_submission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_submission public.property_detail_submissions%rowtype;
  v_property_id uuid;
  v_sort_order integer;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Agency publication access is required.';
  end if;

  select property_id into v_property_id
  from public.property_detail_submissions
  where id = p_submission_id and status = 'approved';
  if v_property_id is null then
    raise exception 'An approved submission is required.';
  end if;
  perform 1 from public.properties where id = v_property_id for update;

  select * into v_submission
  from public.property_detail_submissions
  where id = p_submission_id and status = 'approved'
  for update;

  if not found then
    raise exception 'An approved submission is required.';
  end if;

  if v_submission.photos_published_at is not null then
    return v_submission.property_id;
  end if;

  if (
    select count(distinct selected.storage_path)
    from unnest(v_submission.photo_paths) as selected(storage_path)
    join storage.objects object
      on object.bucket_id = 'property-images'
      and object.name = selected.storage_path
    where split_part(selected.storage_path, '/', 1) = v_submission.property_id::text
      and split_part(selected.storage_path, '/', 2) = v_submission.id::text
      and array_length(string_to_array(selected.storage_path, '/'), 1) = 3
  ) <> cardinality(v_submission.photo_paths) then
    raise exception 'Approved photos have not all been copied to public storage.';
  end if;

  if (
    select count(*) from public.property_images
    where property_id = v_submission.property_id
  ) + cardinality(v_submission.photo_paths) > 8 then
    raise exception 'The property already has the maximum number of photos.';
  end if;

  select coalesce(max(sort_order) + 1, 0) into v_sort_order
  from public.property_images
  where property_id = v_submission.property_id;

  insert into public.property_images (property_id, storage_path, alt_text, sort_order)
  select v_submission.property_id, selected.storage_path,
    property.name || ' property photo',
    v_sort_order + selected.ordinality::integer - 1
  from public.properties property
  cross join unnest(v_submission.photo_paths)
    with ordinality as selected(storage_path, ordinality)
  where property.id = v_submission.property_id;

  update public.property_detail_submissions
  set photos_published_at = now()
  where id = p_submission_id;

  return v_submission.property_id;
end;
$function$;

revoke execute on function public.save_property_details_draft(
  uuid, uuid, text, text, text, text, text, uuid[], text[]
) from public, anon;
grant execute on function public.save_property_details_draft(
  uuid, uuid, text, text, text, text, text, uuid[], text[]
) to authenticated;

revoke execute on function public.submit_property_details(uuid)
  from public, anon;
grant execute on function public.submit_property_details(uuid)
  to authenticated;

revoke execute on function public.review_property_details(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.review_property_details(uuid, text, text, text)
  to service_role;
revoke execute on function public.finish_property_detail_photo_publication(uuid)
  from public, anon, authenticated;
grant execute on function public.finish_property_detail_photo_publication(uuid)
  to service_role;

drop policy if exists "providers can manage own property amenities"
  on public.property_amenities;
create policy "providers can read own property amenities"
on public.property_amenities
for select
to authenticated
using (
  exists (
    select 1
    from public.properties property
    where property.id = property_amenities.property_id
      and property.provider_id = (select private.current_provider_id())
  )
);

drop policy if exists "providers can manage own property images"
  on public.property_images;
create policy "providers can read own property images"
on public.property_images
for select
to authenticated
using (
  exists (
    select 1
    from public.properties property
    where property.id = property_images.property_id
      and property.provider_id = (select private.current_provider_id())
  )
);

create policy "providers can add images to unsubmitted properties"
on public.property_images
for insert
to authenticated
with check (
  exists (
    select 1
    from public.properties property
    where property.id = property_images.property_id
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
);

create policy "providers can remove images from unsubmitted properties"
on public.property_images
for delete
to authenticated
using (
  exists (
    select 1
    from public.properties property
    where property.id = property_images.property_id
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
);

create policy "providers can reorder images on unsubmitted properties"
on public.property_images
for update
to authenticated
using (
  exists (
    select 1
    from public.properties property
    where property.id = property_images.property_id
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
)
with check (
  exists (
    select 1
    from public.properties property
    where property.id = property_images.property_id
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
);

drop policy if exists "providers upload images to editable properties"
  on storage.objects;
create policy "providers upload images to editable properties"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'property-images'
  and array_length(storage.foldername(name), 1) = 1
  and exists (
    select 1
    from public.properties property
    where property.id::text = (storage.foldername(name))[1]
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
);

drop policy if exists "providers delete images from editable properties"
  on storage.objects;
create policy "providers delete images from editable properties"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'property-images'
  and array_length(storage.foldername(name), 1) = 1
  and exists (
    select 1
    from public.properties property
    where property.id::text = (storage.foldername(name))[1]
      and property.provider_id = (select private.current_provider_id())
      and property.publication_status in ('draft', 'rejected')
      and not exists (
        select 1
        from public.property_detail_submissions submission
        where submission.property_id = property.id
          and submission.status in ('pending_review', 'approved')
      )
  )
);

create or replace function public.protect_property_description_updates()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if old.description is distinct from new.description
     and current_user not in ('postgres', 'service_role') then
    raise exception 'Property descriptions are changed only after agency review.';
  end if;

  return new;
end;
$function$;

drop trigger if exists properties_protect_description on public.properties;
create trigger properties_protect_description
before update on public.properties
for each row execute function public.protect_property_description_updates();

create or replace function public.protect_property_agency_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if current_user in ('postgres', 'service_role') or (select private.is_admin()) then
    return new;
  end if;

  if old.name is distinct from new.name
     or old.slug is distinct from new.slug
     or old.university_id is distinct from new.university_id
     or old.area is distinct from new.area
     or old.latitude is distinct from new.latitude
     or old.longitude is distinct from new.longitude
     or old.distance_label is distinct from new.distance_label
     or old.created_at is distinct from new.created_at then
    raise exception 'Property records and operational details are controlled by De Crown Agency.';
  end if;

  return new;
end;
$function$;

drop trigger if exists properties_protect_agency_fields on public.properties;
create trigger properties_protect_agency_fields
before update on public.properties
for each row execute function public.protect_property_agency_fields();
