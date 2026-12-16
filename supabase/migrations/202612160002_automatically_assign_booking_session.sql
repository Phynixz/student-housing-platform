create or replace function public.create_exact_room_hold_for_property_room(
  p_property_room_id uuid,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_student_id uuid := (select auth.uid());
  v_student_university_id uuid;
  v_university_id uuid;
  v_session_id uuid;
  v_existing_booking_id uuid;
  v_existing_room_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'authenticated' or v_student_id is null then
    raise exception 'An authenticated student account is required.';
  end if;

  if p_property_room_id is null
     or p_idempotency_key is null
     or p_idempotency_key <> btrim(p_idempotency_key)
     or length(p_idempotency_key) not between 8 and 128 then
    raise exception 'Provide a physical room and an 8 to 128 character idempotency key.';
  end if;

  select profile.university_id
  into v_student_university_id
  from public.profiles profile
  where profile.id = v_student_id
    and profile.role = 'student';

  if not found or v_student_university_id is null then
    raise exception 'Choose your university in your student profile before booking.';
  end if;

  select booking.id, booking.property_room_id
  into v_existing_booking_id, v_existing_room_id
  from public.room_reservations booking
  where booking.student_user_id = v_student_id
    and booking.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_room_id is distinct from p_property_room_id then
      raise exception 'This idempotency key was already used for a different room or session.';
    end if;
    return v_existing_booking_id;
  end if;

  select property.university_id
  into v_university_id
  from public.property_rooms room
  join public.properties property
    on property.id = room.property_id
  where room.id = p_property_room_id
  for share of room, property;

  if not found or v_university_id is null then
    raise exception 'The selected physical room is not available.';
  end if;

  select session.id
  into v_session_id
  from public.academic_sessions session
  where session.university_id = v_university_id
    and session.status = 'open'
    and session.ends_on > current_date
  order by session.ends_on, session.starts_on, session.id
  limit 1
  for share;

  if not found then
    raise exception 'No open academic session is currently available for this property institution.';
  end if;

  return public.create_exact_room_hold(
    p_property_room_id,
    v_session_id,
    p_idempotency_key
  );
end;
$function$;

revoke all on function public.create_exact_room_hold(uuid, uuid, text)
from public, anon, authenticated, service_role;
revoke all on function public.create_exact_room_hold_for_property_room(uuid, text)
from public, anon, service_role;
grant execute on function public.create_exact_room_hold_for_property_room(uuid, text)
to authenticated;
revoke all on function public.get_own_exact_room_booking_by_key(uuid, uuid, text)
from public, anon, authenticated, service_role;

create or replace function public.get_own_exact_room_booking_by_request_key(
  p_property_room_id uuid,
  p_idempotency_key text
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $function$
  select booking.id
  from public.room_reservations booking
  where booking.student_user_id = (select auth.uid())
    and coalesce((select auth.role()), '') = 'authenticated'
    and booking.property_room_id = p_property_room_id
    and booking.idempotency_key = p_idempotency_key;
$function$;

revoke all on function public.get_own_exact_room_booking_by_request_key(uuid, text)
from public, anon, service_role;
grant execute on function public.get_own_exact_room_booking_by_request_key(uuid, text)
to authenticated;
