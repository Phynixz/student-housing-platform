create function public.get_own_exact_room_bookings()
returns table (
  booking_id uuid,
  property_id uuid,
  property_name text,
  property_slug text,
  room_id uuid,
  room_code text,
  room_type_name text,
  academic_session_id uuid,
  session_name text,
  session_starts_on date,
  session_ends_on date,
  status text,
  hold_expires_at timestamptz,
  payment_started_at timestamptz,
  allocation_id uuid,
  payment_reference text,
  payment_status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select booking.id, property.id, property.name, property.slug,
    room.id, room.room_code, room_type.name, session.id, session.name,
    booking.session_starts_on, booking.session_ends_on,
    case when booking.status = 'held'
              and booking.payment_started_at is null
              and booking.hold_expires_at <= statement_timestamp()
      then 'expired' else booking.status end,
    booking.hold_expires_at, booking.payment_started_at,
    allocation.id, attempt.provider_reference, attempt.status, booking.created_at
  from public.room_reservations booking
  join public.property_rooms room
    on room.id = booking.property_room_id
  join public.room_types room_type on room_type.id = booking.room_type_id
  join public.properties property on property.id = booking.property_id
  join public.academic_sessions session on session.id = booking.academic_session_id
  left join public.room_allocations allocation
    on allocation.booking_id = booking.id
    and allocation.property_room_id = booking.property_room_id
    and allocation.occupancy_slot_id = booking.occupancy_slot_id
  left join lateral (
    select payment.provider_reference, payment.status
    from public.tenant_booking_payment_attempts payment
    where payment.booking_id = booking.id
    order by payment.created_at desc, payment.id desc
    limit 1
  ) attempt on true
  where booking.student_user_id = (select auth.uid())
    and coalesce((select auth.role()), '') = 'authenticated'
  order by booking.created_at desc, booking.id desc;
$function$;

revoke all on function public.get_own_exact_room_bookings()
from public, anon, authenticated, service_role;
grant execute on function public.get_own_exact_room_bookings()
to authenticated;
