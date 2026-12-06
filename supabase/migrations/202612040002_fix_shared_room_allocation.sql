create or replace function private.guard_room_allocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_booking public.room_reservations%rowtype;
  v_room public.property_rooms%rowtype;
begin
  select room.*
  into v_room
  from public.property_rooms room
  where room.id = new.property_room_id
  for share;

  if not found or v_room.operational_status <> 'available' then
    raise exception 'The selected physical room is not available for allocation.';
  end if;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = new.booking_id;

  if not found
     or v_booking.status <> 'paid_awaiting_allocation'
     or v_booking.property_id <> v_room.property_id
     or v_booking.room_type_id <> v_room.room_type_id then
    raise exception 'Only a paid booking for the matching property and room type can be allocated.';
  end if;

  if v_booking.occupancy_slot_id is not null then
    if new.occupancy_slot_id is distinct from v_booking.occupancy_slot_id
       or v_booking.property_room_id is distinct from new.property_room_id
       or new.allocation_source <> 'automatic'
       or new.assigned_by_user_id is not null then
      raise exception 'Exact-room bookings must use their selected room and slot through automatic allocation.';
    end if;
  elsif new.occupancy_slot_id is not null then
    raise exception 'Legacy bookings cannot be assigned invented occupancy slots.';
  elsif new.assigned_by_user_id is distinct from (select auth.uid())
     or not (select private.is_admin()) then
    raise exception 'Agency administrator identity is required for legacy room allocation.';
  end if;

  if exists (
    select 1
    from public.room_allocations allocation
    join public.room_reservations other_booking
      on other_booking.id = allocation.booking_id
    where allocation.property_room_id = new.property_room_id
      and other_booking.id <> new.booking_id
      and other_booking.status in ('allocated', 'reconciliation_required')
      and (
        v_booking.occupancy_slot_id is null
        or other_booking.occupancy_slot_id is null
        or allocation.occupancy_slot_id = new.occupancy_slot_id
      )
      and daterange(
        other_booking.session_starts_on,
        other_booking.session_ends_on,
        '[)'
      ) && daterange(
        v_booking.session_starts_on,
        v_booking.session_ends_on,
        '[)'
      )
  ) then
    raise exception 'This physical room or occupancy unit is already allocated for an overlapping academic session.';
  end if;

  return new;
end;
$function$;
