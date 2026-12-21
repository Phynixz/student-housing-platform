-- Count physical rooms from the same enabled slots and allocation evidence used by checkout.
-- A shared room with one resident and one vacancy counts as both occupied and available.
create function public.own_room_inventory(p_provider uuid)
returns table(room_type_id uuid, total_count integer,occupied_count integer,available_count integer)
language sql stable security definer set search_path='' as $$
 with portfolio as (
  select p.id,p.publication_status,p.verification_status,s.id session_id,s.starts_on,s.ends_on
  from public.properties p join public.providers v on v.id=p.provider_id
  left join lateral (
   select s.id,s.starts_on,s.ends_on from public.academic_sessions s
   where s.university_id=p.university_id and s.ends_on>current_date and s.status in ('open','closed')
   order by (s.status='open') desc,s.ends_on,s.starts_on,s.id limit 1
  ) s on true
  where v.id=p_provider and v.profile_id=auth.uid() and v.provider_type in ('landlord','property_manager')
 ), rooms as (
  select rt.id room_type_id,r.id,
   exists(select from public.room_reservations b join public.room_allocations a
    on a.booking_id=b.id and a.property_room_id=b.property_room_id and a.occupancy_slot_id=b.occupancy_slot_id
    where b.property_room_id=r.id and b.status='allocated'
    and b.session_starts_on<p.ends_on and b.session_ends_on>p.starts_on) occupied,
   case when r.id is not null and p.session_id is not null and p.publication_status='published' and p.verification_status='verified'
    then private.room_available_slot_count(r.id,p.session_id)>0 else false end available
  from portfolio p join public.room_types rt on rt.property_id=p.id
  left join public.property_rooms r on r.room_type_id=rt.id and r.capacity_verified_at is not null and r.max_occupancy is not null
 )
 select r.room_type_id,count(r.id)::integer,count(*) filter(where r.occupied)::integer,
  count(*) filter(where r.available)::integer from rooms r group by r.room_type_id
$$;
revoke all on function public.own_room_inventory(uuid) from public,anon;
grant execute on function public.own_room_inventory(uuid) to authenticated;

create function public.own_booking_dates() returns table(booking_id uuid,check_in date)
language sql stable security definer set search_path='' as $$
 select d.booking_id,d.check_in from public.confirmed_booking_dates d
 join public.room_reservations b on b.id=d.booking_id where b.student_user_id=auth.uid()
$$;
revoke all on function public.own_booking_dates() from public,anon;
grant execute on function public.own_booking_dates() to authenticated;
