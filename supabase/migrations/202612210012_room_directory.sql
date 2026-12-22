-- Continue using exact-room allocations for every resident identity. Keep this
-- projection server-only. Existing callers select their original columns.
create or replace view public.stay_directory as
select b.id,b.student_user_id,b.property_id,b.status,b.session_starts_on,b.session_ends_on,
  p.name property,s.name session,r.room_code,f.full_name,
  (b.status='allocated' and a.id is not null) confirmed,
  b.property_room_id,d.check_in confirmed_check_in,b.academic_session_id,p.provider_id
from public.room_reservations b join public.properties p on p.id=b.property_id
join public.academic_sessions s on s.id=b.academic_session_id
join public.property_rooms r on r.id=b.property_room_id
join public.profiles f on f.id=b.student_user_id
left join public.room_allocations a on a.booking_id=b.id and a.property_room_id=b.property_room_id and a.occupancy_slot_id=b.occupancy_slot_id
left join public.confirmed_booking_dates d on d.booking_id=b.id;
revoke all on public.stay_directory from public,anon,authenticated;
grant select on public.stay_directory to service_role;

create function public.room_directory(
 p_property uuid default null, p_institution uuid default null, p_room uuid default null,
 p_session uuid default null, p_query text default '', p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare agency boolean:=false; landlord uuid;
begin
 if auth.role()='service_role' then
   select exists(select from public.agency_staff where email=private.agency_actor()
     and role in ('owner','manager') and status='active' and not must_reset) into agency;
   if not agency then raise exception 'Property staff required'; end if;
 elsif auth.role()='authenticated' then
   select v.id into landlord from public.providers v join public.profiles f on f.id=v.profile_id
     where f.id=auth.uid() and f.role='provider' and v.provider_type in ('landlord','property_manager');
   if landlord is null or p_property is null then raise exception 'A landlord property is required';end if;
 else raise exception 'Sign in required';end if;

 return (
 with portfolio as materialized (
   select p.id,p.name,p.university_id,u.name institution
   from public.properties p join public.universities u on u.id=p.university_id
   where agency or (p.provider_id=landlord and p.id=p_property)
 ), matches as (
   select r.id,r.room_code,r.property_id,p.name property,p.institution,p.university_id,
     t.name room_type,t.annual_rent,r.occupancy_arrangement,r.operational_status,
     case when r.capacity_verified_at is not null then r.max_occupancy end capacity
   from portfolio p join public.property_rooms r on r.property_id=p.id
   join public.room_types t on t.id=r.room_type_id
   where (p_room is null or r.id=p_room)
     and (p_property is null or p.id=p_property)
     and (p_institution is null or p.university_id=p_institution)
     and (p_room is not null or strpos(lower(concat_ws(' ',r.room_code,t.name,p.name,p.institution)),lower(left(trim(coalesce(p_query,'')),100)))>0)
 ), page as (
   select * from matches order by property,room_code,id
   limit 24 offset case when p_room is null then greatest(p_offset,0) else 0 end
 ), details as (
  select r.*,s.id session_id,s.name session,s.starts_on,s.ends_on,s.status session_status,
    case when s.id is null then 0 else private.room_available_slot_count(r.id,s.id) end available,
    stays.occupied,stays.residents,
    (select coalesce(jsonb_agg(f.display_name order by f.display_name),'[]')
     from public.property_room_features rf join public.room_features f on f.feature_key=rf.feature_key
     where rf.property_room_id=r.id) features
  from page r
  left join lateral (
    select a.* from public.academic_sessions a
    where a.university_id=r.university_id and a.status<>'draft' and (p_session is null or a.id=p_session)
    order by (a.starts_on<=current_date and a.ends_on>current_date) desc,
      (a.ends_on>current_date) desc,(a.status='open') desc,
      case when a.ends_on>current_date then a.starts_on end,a.ends_on desc,a.id limit 1
  ) s on true
  cross join lateral (
    select count(distinct a.occupancy_slot_id) occupied,
      coalesce(jsonb_agg(jsonb_build_object('booking',b.id,'student',b.student_user_id,
       'name',f.full_name,'session',term.name,'check_in',d.check_in,'slot',sl.slot_number)
       order by sl.slot_number,b.id) filter(where p_room=r.id),'[]') residents
    from public.room_reservations b
    join public.room_allocations a on a.booking_id=b.id and a.property_room_id=b.property_room_id
       and a.occupancy_slot_id=b.occupancy_slot_id
    join public.room_occupancy_slots sl on sl.id=a.occupancy_slot_id and sl.property_room_id=r.id
    join public.profiles f on f.id=b.student_user_id
    join public.academic_sessions term on term.id=b.academic_session_id
    left join public.confirmed_booking_dates d on d.booking_id=b.id
    where b.property_id=r.property_id and b.property_room_id=r.id and b.status='allocated'
      and b.session_starts_on<s.ends_on and b.session_ends_on>s.starts_on
  ) stays
 )
 select jsonb_build_object(
   'total',(select count(*) from matches),
   'rooms',coalesce((select jsonb_agg(d order by d.property,d.room_code,d.id) from details d),'[]'),
   'properties',coalesce((select jsonb_agg(p order by p.name,p.id) from portfolio p where agency and p_room is null),'[]'),
   'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name) order by a.starts_on desc)
     from public.academic_sessions a where a.status<>'draft' and exists(
       select from portfolio p where p.university_id=a.university_id
       and (p.id=p_property or exists(select from page where property_id=p.id and id=p_room))
     )),'[]')
 ));
end $$;
revoke all on function public.room_directory(uuid,uuid,uuid,uuid,text,integer) from public,anon;
grant execute on function public.room_directory(uuid,uuid,uuid,uuid,text,integer) to authenticated,service_role;
