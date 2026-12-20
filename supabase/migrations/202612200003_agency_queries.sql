create extension if not exists pg_trgm with schema extensions;
create index property_name_search on public.properties using gin (name extensions.gin_trgm_ops);
create index property_area_search on public.properties using gin (area extensions.gin_trgm_ops);
create index institution_search on public.universities using gin (name extensions.gin_trgm_ops);
create index provider_search on public.providers using gin (display_name extensions.gin_trgm_ops);
create index profile_search on public.profiles using gin (full_name extensions.gin_trgm_ops);
create index phone_search on public.profiles using gin (phone extensions.gin_trgm_ops);

create function public.search_directory(p_kind text,p_query text,p_state text,p_offset int,p_record uuid)
returns table(id uuid) language sql stable security definer set search_path='' as $$
  with pattern as (select '%' || replace(replace(replace(p_query,'\','\\'),'%','\%'),'_','\_') || '%' as q),
  matches as (
    select a.id, a.name as label from public.properties a,pattern
    where p_kind='properties' and (p_state='' or a.publication_status::text=p_state)
      and (p_query='' or a.name ilike q or a.area ilike q
        or a.university_id in (select u.id from public.universities u where u.name ilike q)
        or a.provider_id in (select p.id from public.providers p where p.display_name ilike q))
    union all
    select p.id, p.display_name from public.providers p,pattern
    where p_kind='clients' and (p_record is null or p.id=p_record)
      and (p_query='' or p.display_name ilike q or p.profile_id in
        (select f.id from public.profiles f where f.full_name ilike q or f.phone ilike q))
    union all
    select f.id, f.full_name from public.profiles f,pattern
    where p_kind='students' and f.role='student' and (p_query='' or f.full_name ilike q)
  )
  select m.id from matches m order by m.label,m.id limit 13 offset greatest(0,p_offset)
$$;
revoke all on function public.search_directory(text,text,text,int,uuid) from public,anon,authenticated;
grant execute on function public.search_directory(text,text,text,int,uuid) to service_role;

create view public.agency_holds as
select r.id,r.property_id,p.name as property,room.room_code,s.name as session,r.status,r.hold_expires_at,
  case when r.status='held' and r.payment_started_at is null and r.hold_expires_at<=now() then 'overdue'
    when r.status='held' then 'held' else r.status end as stage,
  (select count(*) from public.exact_room_checkouts c where c.booking_id=r.id) as attempts,
  (select count(*) from public.audit_events e join public.exact_room_checkouts c on c.reference=e.record_id where c.booking_id=r.id and e.entity='payment_retries' and e.action='started') as retries,
  (select jsonb_agg(jsonb_build_object('reference',c.reference,'status',coalesce(c.gateway_status,c.initialization_status),'at',c.created_at) order by c.created_at desc)
    from public.exact_room_checkouts c where c.booking_id=r.id) as history,
  (select jsonb_agg(jsonb_build_object('at',e.created_at,'status',e.action,'reference',c.reference) order by e.id desc)
     from public.audit_events e join public.exact_room_checkouts c on c.reference=e.record_id
     where c.booking_id=r.id and e.entity='payment_retries') as retry_history
from public.room_reservations r join public.properties p on p.id=r.property_id
join public.academic_sessions s on s.id=r.academic_session_id
join public.property_rooms room on room.id=r.property_room_id;

create view public.agency_performance as
select p.id,p.name,p.publication_status,p.submitted_at,p.reviewed_at,
  (select count(*) from public.inspection_requests i where i.property_id=p.id) inspections,
  (select count(*) from public.reports r where r.property_id=p.id and r.status in ('open','reviewing')) active_reports,
  (select count(*) from public.room_reservations b where b.property_id=p.id and b.status='allocated') allocations
from public.properties p;

create view public.agency_occupancy as
with slots as (
  select s.name as session,s.id as session_id,p.name as property,p.id as property_id,sl.id,
    case when claims.occupied then 'occupied' when claims.held then 'held'
      when not sl.is_enabled or room.operational_status<>'available' or room.capacity_verified_at is null
        or p.publication_status<>'published' or p.verification_status<>'verified' then 'unavailable'
      else 'free' end kind
  from public.academic_sessions s join public.properties p on p.university_id=s.university_id
  join public.property_rooms room on room.property_id=p.id
  join public.room_occupancy_slots sl on sl.property_room_id=room.id
  left join lateral (
    select bool_or(r.status='allocated') as occupied,
      bool_or(r.status in ('payment_pending','paid_awaiting_allocation','reconciliation_required')
        or (r.status='held' and (r.payment_started_at is not null or r.hold_expires_at>now()))) as held
    from public.room_reservations r where r.occupancy_slot_id=sl.id
      and r.session_starts_on<s.ends_on and s.starts_on<r.session_ends_on
  ) claims on true
)
select session_id,session,property_id,property,count(*) as total,
  count(*) filter(where kind='occupied') as occupied,count(*) filter(where kind='held') as held,
  count(*) filter(where kind='unavailable') as unavailable,count(*) filter(where kind='free') as free
from slots group by session_id,session,property_id,property;

create view public.application_options as
select a.university_id,a.id property_id,a.name property,t.id room_type_id,t.name room_type,s.id session_id,s.name session
from public.properties a join public.room_types t on t.property_id=a.id
join public.academic_sessions s on s.university_id=a.university_id and s.status='open'
where a.publication_status='published' and a.verification_status='verified';

create view public.maintenance_stays as
select b.id,b.student_user_id,p.name property,r.room_code,pr.profile_id provider_user
from public.room_reservations b join public.property_rooms r on r.id=b.property_room_id
join public.properties p on p.id=b.property_id join public.providers pr on pr.id=p.provider_id
where b.status='allocated' and current_date>=b.session_starts_on and current_date<b.session_ends_on;

revoke all on public.agency_holds,public.agency_performance,public.agency_occupancy,public.application_options,public.maintenance_stays from public,anon,authenticated;
grant select on public.agency_holds,public.agency_performance,public.agency_occupancy,public.application_options,public.maintenance_stays to service_role;

create function public.resubmit_application(p_student uuid,p_id uuid,p_path text,p_mime text,p_category text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.accommodation_applications set status='submitted',submitted_at=now(), reviewed_at=null
    where id=p_id and student_id=p_student and status='changes_requested';
  if not found then return false; end if;
  insert into public.application_documents(application_id,object_path,mime,category) values(p_id,p_path,p_mime,p_category);
  return true;
end $$;
revoke all on function public.resubmit_application(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.resubmit_application(uuid,uuid,text,text,text) to service_role;

-- Observe expired uninitiated holds. Payment state and slot ownership are never changed here.
create unique index one_expiry_notice on public.agency_notifications(record_id)
where queue='payments' and summary='Hold deadline passed';
create function private.monitor_hold_deadlines() returns void language sql security definer set search_path='' as $$
  insert into public.agency_notifications(queue,summary,record_id)
  select 'payments','Hold deadline passed',id::text from public.room_reservations
  where status='held' and payment_started_at is null and hold_expires_at<=now()
  on conflict do nothing
$$;
revoke all on function private.monitor_hold_deadlines() from public,anon,authenticated;
select cron.schedule('decrown-hold-monitor','* * * * *','select private.monitor_hold_deadlines()');

create view public.agency_maintenance as
select m.*,p.name property,r.room_code from public.maintenance_requests m
join public.room_reservations b on b.id=m.booking_id
join public.properties p on p.id=b.property_id
join public.property_rooms r on r.id=b.property_room_id;
revoke all on public.agency_maintenance from public,anon,authenticated;
grant select on public.agency_maintenance to service_role;
