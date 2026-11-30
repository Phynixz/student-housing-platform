do $block$
begin
  update storage.buckets
  set public = false
  where id = 'property-images';

  if not found then
    raise exception 'The property-images storage bucket must exist before it can be made private.';
  end if;
end;
$block$;

create or replace function public.protect_property_description_updates()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_provider_id uuid;
begin
  if old.description is distinct from new.description
     and current_user not in ('postgres', 'service_role') then
    v_provider_id := (select private.current_provider_id());

    if not (
      old.provider_id = v_provider_id
      and old.publication_status in ('draft', 'rejected')
      and new.publication_status = old.publication_status
      and exists (
        select 1
        from public.providers provider
        where provider.id = v_provider_id
          and provider.provider_type in ('landlord', 'property_manager')
      )
    ) then
      raise exception 'Property descriptions can only be edited on an owned draft or returned submission.';
    end if;
  end if;

  return new;
end;
$function$;

create or replace function public.protect_property_agency_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_provider_id uuid;
  v_can_edit_submission boolean;
begin
  if current_user in ('postgres', 'service_role') or (select private.is_admin()) then
    return new;
  end if;

  v_provider_id := (select private.current_provider_id());
  v_can_edit_submission :=
    old.provider_id = v_provider_id
    and old.publication_status in ('draft', 'rejected')
    and new.publication_status = old.publication_status
    and exists (
      select 1
      from public.providers provider
      where provider.id = v_provider_id
        and provider.provider_type in ('landlord', 'property_manager')
    );

  if v_can_edit_submission then
    if old.latitude is distinct from new.latitude
       or old.longitude is distinct from new.longitude
       or old.created_at is distinct from new.created_at then
      raise exception 'Property coordinates and creation records are controlled by De Crown Agency.';
    end if;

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

create or replace function public.get_landlord_property_detail_review_history(
  p_property_id uuid
)
returns table (
  id uuid,
  submission_id uuid,
  decision text,
  notes text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_provider_id uuid;
begin
  v_provider_id := (select private.current_provider_id());

  if v_provider_id is null or not exists (
    select 1
    from public.properties property
    join public.providers provider on provider.id = property.provider_id
    where property.id = p_property_id
      and property.provider_id = v_provider_id
      and provider.provider_type in ('landlord', 'property_manager')
  ) then
    raise exception 'The property does not belong to this landlord account.';
  end if;

  return query
  select event.id, event.submission_id, event.decision, event.notes, event.created_at
  from public.property_detail_review_events event
  join public.property_detail_submissions submission
    on submission.id = event.submission_id
  where event.property_id = p_property_id
    and submission.property_id = p_property_id
    and submission.provider_id = v_provider_id
  order by event.created_at desc, event.id desc;
end;
$function$;

revoke all on function public.get_landlord_property_detail_review_history(uuid)
  from public, anon, authenticated;
grant execute on function public.get_landlord_property_detail_review_history(uuid)
  to authenticated;
