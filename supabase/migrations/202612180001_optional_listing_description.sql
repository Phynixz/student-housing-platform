-- A description is optional. Keep review, photo, inventory and verification safeguards.
create or replace function private.check_listing_readiness()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_detail_status text;
  v_photo_paths text[];
  v_photos_published_at timestamptz;
begin
  if new.publication_status is not distinct from old.publication_status
     or new.publication_status not in ('pending_review'::public.publication_status, 'published'::public.publication_status) then
    return new;
  end if;

  select status, photo_paths, photos_published_at
  into v_detail_status, v_photo_paths, v_photos_published_at
  from public.property_detail_submissions
  where property_id = new.id
  order by updated_at desc, id desc
  limit 1;

  if found and v_detail_status <> 'approved' then
    raise exception 'Property details must be approved before listing review.';
  end if;
  if found and cardinality(v_photo_paths) > 0 and v_photos_published_at is null then
    raise exception 'Approved property photos must finish publication before listing review.';
  end if;
  if not exists (select 1 from public.property_images where property_id = new.id) then
    raise exception 'At least one photo is required.';
  end if;
  return new;
end;
$function$;

create or replace function public.publish_approved_property_details(
  p_submission_id uuid,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_property_id uuid;
  v_provider_id uuid;
  v_status public.publication_status;
  v_verification public.verification_status;
  v_latest_submission uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;
  if p_submission_id is null or length(coalesce(p_notes, '')) > 2000 then
    raise exception 'A valid submission and review note are required.';
  end if;
  select property_id into v_property_id from public.property_detail_submissions where id = p_submission_id;
  if v_property_id is null then raise exception 'Property details submission not found.'; end if;
  select provider_id, publication_status, verification_status
  into v_provider_id, v_status, v_verification
  from public.properties where id = v_property_id for update;
  if not found then raise exception 'Property not found.'; end if;

  select id into v_latest_submission from public.property_detail_submissions
  where property_id = v_property_id order by updated_at desc, id desc limit 1;
  if v_latest_submission is distinct from p_submission_id or not exists (
    select 1 from public.property_detail_submissions where id = p_submission_id
      and provider_id = v_provider_id and status = 'approved' and photos_published_at is not null
  ) then raise exception 'The latest property details and photos must be approved.'; end if;
  if v_status = 'published' and v_verification = 'verified' then return v_property_id; end if;
  if v_status not in ('draft', 'rejected', 'pending_review') then
    raise exception 'This listing cannot be published from its current status.';
  end if;
  if not exists (select 1 from public.providers where id = v_provider_id and verification_status = 'verified') then
    raise exception 'The landlord must be verified before publication.';
  end if;
  if not exists (select 1 from public.room_types where property_id = v_property_id) then
    raise exception 'The property needs an approved room type before publication.';
  end if;
  if not exists (select 1 from public.property_images where property_id = v_property_id) then
    raise exception 'The listing needs a photo.';
  end if;
  if v_status in ('draft', 'rejected') then
    update public.properties set publication_status = 'pending_review', verification_status = 'pending'
    where id = v_property_id;
  end if;
  return public.record_listing_review('property_published', v_property_id, p_notes);
end;
$function$;

revoke all on function public.publish_approved_property_details(uuid, text) from public, anon, authenticated;
grant execute on function public.publish_approved_property_details(uuid, text) to service_role;
