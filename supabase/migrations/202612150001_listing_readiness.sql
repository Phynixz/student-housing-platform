create or replace function private.check_listing_readiness()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_description text;
  v_detail_status text;
  v_photo_paths text[];
  v_photos_published_at timestamptz;
begin
  if new.publication_status is not distinct from old.publication_status
     or new.publication_status not in (
       'pending_review'::public.publication_status,
       'published'::public.publication_status
     ) then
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

  -- Match JavaScript trim() and its UTF-16 length used by the submission form.
  v_description := btrim(coalesce(new.description, ''),
    E' \t\n\r\f\013' || U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
  if char_length(v_description) + (
    select count(*) from pg_catalog.regexp_matches(v_description, U&'[\+010000-\+10FFFF]', 'g')
  ) < 20 then
    raise exception 'A description of at least 20 characters is required.';
  end if;

  if not exists (
    select 1 from public.property_images where property_id = new.id
  ) then
    raise exception 'At least one photo is required.';
  end if;

  return new;
end;
$function$;

create trigger properties_check_listing_readiness
before update of publication_status on public.properties
for each row execute function private.check_listing_readiness();

create or replace function private.protect_listing_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_status public.publication_status;
begin
  if tg_op = 'UPDATE' and new.property_id is not distinct from old.property_id then
    return new;
  end if;

  select publication_status into v_status
  from public.properties where id = old.property_id for update;

  if v_status in ('pending_review'::public.publication_status, 'published'::public.publication_status)
     and not exists (
       select 1 from public.property_images
       where property_id = old.property_id and id <> old.id
     ) then
    raise exception 'A listing in review or published must retain at least one photo.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

create trigger property_images_protect_listing_photo
before delete or update of property_id on public.property_images
for each row execute function private.protect_listing_photo();
