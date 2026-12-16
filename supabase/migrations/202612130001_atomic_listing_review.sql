create or replace function private.guard_provider_property_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if (select private.is_admin()) then
    return new;
  end if;

  if coalesce((select auth.role()), '') = 'service_role'
     and current_setting('app.listing_review', true) = 'on'
     and old.publication_status = 'pending_review'::public.publication_status
     and (pg_catalog.to_jsonb(new) - array['publication_status', 'verification_status', 'published_at', 'updated_at'])
       = (pg_catalog.to_jsonb(old) - array['publication_status', 'verification_status', 'published_at', 'updated_at'])
     and (
       (new.publication_status = 'published'::public.publication_status
        and new.verification_status = 'verified'::public.verification_status
        and new.published_at is not null)
       or
       (new.publication_status = 'rejected'::public.publication_status
        and new.verification_status = 'rejected'::public.verification_status
        and new.published_at is null)
     ) then
    return new;
  end if;

  if old.provider_id is distinct from new.provider_id then
    raise exception 'Property ownership cannot be changed.';
  end if;

  if old.publication_status not in (
    'draft'::public.publication_status,
    'rejected'::public.publication_status
  ) then
    raise exception 'This property is locked for full editing.';
  end if;

  if new.publication_status not in (
    old.publication_status,
    'pending_review'::public.publication_status
  ) then
    raise exception 'Invalid property publication status change.';
  end if;

  if new.publication_status = 'pending_review'::public.publication_status then
    if new.verification_status <> 'pending'::public.verification_status then
      raise exception 'Submitted properties must be pending verification.';
    end if;
  elsif new.verification_status is distinct from old.verification_status then
    raise exception 'Verification status cannot be changed directly.';
  end if;

  if new.published_at is distinct from old.published_at then
    raise exception 'Published timestamp cannot be changed directly.';
  end if;

  return new;
end;
$function$;

create or replace function public.record_listing_review(
  p_action text,
  p_target_id uuid,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_provider_id uuid;
  v_provider_status public.verification_status;
  v_property_status public.publication_status;
  v_updated_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Agency review access is required.';
  end if;

  if p_action is null or p_action not in (
    'provider_verified', 'property_published', 'property_rejected'
  ) or p_target_id is null then
    raise exception 'A valid review action and target are required.';
  end if;

  if p_action = 'property_rejected'
     and length(btrim(coalesce(p_notes, ''))) < 5 then
    raise exception 'Add a short reason before rejecting the property.';
  end if;

  if p_action = 'provider_verified' then
    update public.providers
    set verification_status = 'verified'
    where id = p_target_id
    returning id into v_updated_id;

    if v_updated_id is null then
      raise exception 'Provider could not be verified.';
    end if;
  else
    select provider_id, publication_status
    into v_provider_id, v_property_status
    from public.properties
    where id = p_target_id
    for update;

    if v_provider_id is null or v_property_status <> 'pending_review' then
      raise exception 'This property is no longer awaiting review.';
    end if;

    perform pg_catalog.set_config('app.listing_review', 'on', true);
    if p_action = 'property_published' then
      select verification_status into v_provider_status
      from public.providers
      where id = v_provider_id
      for update;

      if v_provider_status is distinct from 'verified'::public.verification_status then
        raise exception 'Verify the provider before publishing this property.';
      end if;

      update public.properties
      set publication_status = 'published',
          verification_status = 'verified',
          published_at = now()
      where id = p_target_id;
    else
      update public.properties
      set publication_status = 'rejected',
          verification_status = 'rejected',
          published_at = null
      where id = p_target_id;
    end if;
    perform pg_catalog.set_config('app.listing_review', 'off', true);
    v_updated_id := p_target_id;
  end if;

  insert into public.verification_events (admin_user_id, action, notes, property_id, provider_id)
  values (
    null,
    p_action,
    nullif(btrim(coalesce(p_notes, '')), ''),
    case when p_action <> 'provider_verified' then p_target_id else null end,
    case when p_action = 'provider_verified' then p_target_id else null end
  );

  return v_updated_id;
end;
$function$;

revoke all on function public.record_listing_review(text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.record_listing_review(text, uuid, text)
  to service_role;
