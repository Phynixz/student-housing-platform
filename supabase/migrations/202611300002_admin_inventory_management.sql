-- Add database-enforced agency operations for session calendars and room inventory.

create or replace function private.prevent_academic_session_overlap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform 1
  from public.universities university
  where university.id = new.university_id
  for update;

  if not found then
    raise exception 'The selected institution does not exist.';
  end if;

  if exists (
    select 1
    from public.academic_sessions existing
    where existing.university_id = new.university_id
      and existing.id is distinct from new.id
      and daterange(existing.starts_on, existing.ends_on, '[)')
        && daterange(new.starts_on, new.ends_on, '[)')
  ) then
    raise exception 'Academic session dates overlap another session for this institution.';
  end if;

  return new;
end;
$function$;

revoke all on function private.prevent_academic_session_overlap()
from public, anon, authenticated;

create trigger academic_sessions_prevent_overlap_on_insert
before insert on public.academic_sessions
for each row execute function private.prevent_academic_session_overlap();

create trigger academic_sessions_prevent_overlap_on_update
before update of university_id, starts_on, ends_on
on public.academic_sessions
for each row execute function private.prevent_academic_session_overlap();

create or replace function public.create_academic_session(
  p_university_id uuid,
  p_name text,
  p_starts_on date,
  p_ends_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_session_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_university_id is null
     or p_name is null
     or length(btrim(p_name)) not between 1 and 120
     or p_starts_on is null
     or p_ends_on is null
     or p_ends_on <= p_starts_on then
    raise exception 'Provide an institution, session name, and valid start/end dates.';
  end if;

  insert into public.academic_sessions (
    university_id, name, starts_on, ends_on, status
  )
  values (
    p_university_id, btrim(p_name), p_starts_on, p_ends_on, 'draft'
  )
  returning id into v_session_id;

  return v_session_id;
end;
$function$;

revoke all on function public.create_academic_session(uuid, text, date, date)
from public, anon, authenticated;
grant execute on function public.create_academic_session(uuid, text, date, date)
to service_role;

create or replace function public.set_academic_session_status(
  p_session_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_status is null or p_status not in ('open', 'closed') then
    raise exception 'Choose an open or closed session status.';
  end if;

  update public.academic_sessions
  set status = p_status,
      updated_at = now()
  where id = p_session_id
    and status <> 'archived';

  if not found then
    raise exception 'The session was not found or is archived.';
  end if;
end;
$function$;

revoke all on function public.set_academic_session_status(uuid, text)
from public, anon, authenticated;
grant execute on function public.set_academic_session_status(uuid, text)
to service_role;

create or replace function public.register_property_room(
  p_room_type_id uuid,
  p_room_code text,
  p_operational_status text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_property_id uuid;
  v_room_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_room_type_id is null
     or p_room_code is null
     or p_room_code <> btrim(p_room_code)
     or length(p_room_code) not between 1 and 80
     or p_operational_status is null
     or p_operational_status not in ('available', 'maintenance', 'inactive') then
    raise exception 'Provide a room type, room identifier, and valid operational status.';
  end if;

  select room_type.property_id
  into v_property_id
  from public.room_types room_type
  join public.properties property
    on property.id = room_type.property_id
  where room_type.id = p_room_type_id
    and property.publication_status = 'published'
    and property.verification_status = 'verified';

  if not found then
    raise exception 'Rooms can only be registered for an approved property and existing room type.';
  end if;

  insert into public.property_rooms (
    property_id, room_type_id, room_code, operational_status
  )
  values (
    v_property_id, p_room_type_id, p_room_code, p_operational_status
  )
  returning id into v_room_id;

  return v_room_id;
end;
$function$;

revoke all on function public.register_property_room(uuid, text, text)
from public, anon, authenticated;
grant execute on function public.register_property_room(uuid, text, text)
to service_role;

create or replace function public.set_property_room_status(
  p_room_id uuid,
  p_operational_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_operational_status is null
     or p_operational_status not in ('available', 'maintenance', 'inactive') then
    raise exception 'Choose an available, maintenance, or inactive room status.';
  end if;

  update public.property_rooms
  set operational_status = p_operational_status,
      updated_at = now()
  where id = p_room_id;

  if not found then
    raise exception 'Physical room not found.';
  end if;
end;
$function$;

revoke all on function public.set_property_room_status(uuid, text)
from public, anon, authenticated;
grant execute on function public.set_property_room_status(uuid, text)
to service_role;
