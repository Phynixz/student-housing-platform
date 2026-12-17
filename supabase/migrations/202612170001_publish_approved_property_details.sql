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

  select property_id into v_property_id
  from public.property_detail_submissions
  where id = p_submission_id;
  if v_property_id is null then
    raise exception 'Property details submission not found.';
  end if;

  select provider_id, publication_status, verification_status
  into v_provider_id, v_status, v_verification
  from public.properties where id = v_property_id for update;
  if not found then
    raise exception 'Property not found.';
  end if;

  select id into v_latest_submission
  from public.property_detail_submissions
  where property_id = v_property_id
  order by updated_at desc, id desc
  limit 1;
  if v_latest_submission is distinct from p_submission_id or not exists (
    select 1 from public.property_detail_submissions
    where id = p_submission_id and provider_id = v_provider_id
      and status = 'approved' and photos_published_at is not null
  ) then
    raise exception 'The latest property details and photos must be approved.';
  end if;

  if v_status = 'published' and v_verification = 'verified' then
    return v_property_id;
  end if;
  if v_status not in ('draft', 'rejected', 'pending_review') then
    raise exception 'This listing cannot be published from its current status.';
  end if;
  if not exists (
    select 1 from public.providers
    where id = v_provider_id and verification_status = 'verified'
  ) then
    raise exception 'The landlord must be verified before publication.';
  end if;
  if not exists (select 1 from public.room_types where property_id = v_property_id) then
    raise exception 'The property needs an approved room type before publication.';
  end if;
  if not exists (
    select 1 from public.properties property
    where property.id = v_property_id
      and char_length(btrim(coalesce(property.description, ''),
        E' \t\n\r\f\013' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))
      + (select count(*) from pg_catalog.regexp_matches(
        btrim(coalesce(property.description, ''),
          E' \t\n\r\f\013' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'),
        U&'[\+010000-\+10FFFF]', 'g')) >= 20
  ) or not exists (select 1 from public.property_images where property_id = v_property_id) then
    raise exception 'The listing needs a description of at least 20 characters and a photo.';
  end if;

  if v_status in ('draft', 'rejected') then
    update public.properties
    set publication_status = 'pending_review', verification_status = 'pending'
    where id = v_property_id;
  end if;

  return public.record_listing_review('property_published', v_property_id, p_notes);
end;
$function$;

revoke all on function public.publish_approved_property_details(uuid, text)
from public, anon, authenticated;
grant execute on function public.publish_approved_property_details(uuid, text)
to service_role;
