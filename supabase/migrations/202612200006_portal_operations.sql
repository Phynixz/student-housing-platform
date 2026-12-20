-- Agency publications never reference the private application evidence bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('agency-publications','agency-publications',false,900000,array['application/pdf']);
create table public.agency_publications(
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties,
  booking_id uuid references public.room_reservations,
  recipient uuid not null references public.profiles,
  audience text not null check(audience in ('student','provider')),
  category text not null check(category in ('agreement','inspection','statement','receipt','check_in','house_rules')),
  title text not null check(length(trim(title)) between 1 and 120),
  object_path text unique not null, created_at timestamptz not null default now(),
  check((audience='student')=(booking_id is not null))
);
create index publication_recipient on public.agency_publications(recipient,audience,created_at desc);

create table public.portal_requests(
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties,
  requester uuid not null references public.profiles,
  booking_id uuid references public.room_reservations,
  kind text not null check(kind in ('renewal','transfer','correction','pause','archive','display_name','media','rent','fee')),
  details text not null check(length(trim(details)) between 5 and 1500),
  effective_on date, amount_naira numeric(12,2),
  status text not null default 'pending' check(status in ('pending','approved','declined')),
  feedback text,created_at timestamptz not null default now(),reviewed_at timestamptz,
  check((kind in ('renewal','transfer'))=(booking_id is not null)),
  check(kind not in ('rent','fee') or (effective_on is not null and amount_naira is not null and amount_naira>=0))
);
create index portal_request_owner on public.portal_requests(requester,property_id,created_at desc);
create unique index pending_stay_request on public.portal_requests(booking_id,kind) where status='pending' and booking_id is not null;
alter table public.agency_publications enable row level security;
alter table public.portal_requests enable row level security;
revoke all on public.agency_publications,public.portal_requests from public,anon,authenticated;
grant select,insert on public.agency_publications,public.portal_requests to service_role;
grant update on public.portal_requests to service_role;
alter table public.maintenance_requests add column approved_cost_naira numeric(12,2) check(approved_cost_naira>=0);

create view public.stay_directory as
select b.id,b.student_user_id,b.property_id,b.status,b.session_starts_on,b.session_ends_on,
  p.name property,s.name session,r.room_code,f.full_name,
  (b.status='allocated' and a.id is not null) confirmed
from public.room_reservations b join public.properties p on p.id=b.property_id
join public.academic_sessions s on s.id=b.academic_session_id
join public.property_rooms r on r.id=b.property_room_id
join public.profiles f on f.id=b.student_user_id
left join public.room_allocations a on a.booking_id=b.id and a.property_room_id=b.property_room_id and a.occupancy_slot_id=b.occupancy_slot_id;

create view public.landlord_room_sessions as
select p.provider_id,p.id property_id,r.room_code,r.operational_status,r.max_occupancy,s.name session,
  count(distinct sl.id) filter(where claims.occupied) occupied,
  count(distinct sl.id) filter(where claims.held and not claims.occupied) held
from public.properties p join public.property_rooms r on r.property_id=p.id
left join public.academic_sessions s on s.university_id=p.university_id and s.status<>'draft'
left join public.room_occupancy_slots sl on sl.property_room_id=r.id and sl.is_enabled
left join lateral (
 select bool_or(b.status='allocated') occupied,
 bool_or(b.status in ('payment_pending','paid_awaiting_allocation','reconciliation_required')
  or (b.status='held' and (b.payment_started_at is not null or b.hold_expires_at>now()))) held
 from public.room_reservations b where b.occupancy_slot_id=sl.id and b.session_starts_on<s.ends_on and b.session_ends_on>s.starts_on
) claims on true where r.capacity_verified_at is not null
group by p.provider_id,p.id,r.id,s.id;
create view public.property_repairs as
select b.property_id,r.room_code,m.status,m.progress,m.approved_cost_naira,m.created_at
from public.maintenance_requests m join public.room_reservations b on b.id=m.booking_id
join public.property_rooms r on r.id=b.property_room_id;
revoke all on public.stay_directory,public.landlord_room_sessions,public.property_repairs from public,anon,authenticated;
grant select on public.stay_directory,public.landlord_room_sessions,public.property_repairs to service_role;

create function private.guard_portal_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.booking_id is null then
     if not exists(select from public.properties p join public.providers v on v.id=p.provider_id where p.id=new.property_id and v.profile_id=new.requester and v.provider_type in ('landlord','property_manager')) then raise exception 'Wrong provider'; end if;
   elsif not exists(select from public.stay_directory where id=new.booking_id and property_id=new.property_id and student_user_id=new.requester and confirmed and session_ends_on>current_date and (new.kind='renewal' or session_starts_on<=current_date)) then raise exception 'No eligible stay'; end if;
   insert into public.agency_notifications(queue,summary,record_id) values('properties',replace(new.kind,'_',' ')||' request',new.id);
 elsif old.status='pending' and new.status<>'pending' then
   insert into public.account_notifications(recipient,message) values(new.requester,replace(new.kind,'_',' ')||' request '||new.status||'. '||new.feedback);
 else raise exception 'Request already decided'; end if;
 return new;
end $$;
create trigger portal_request_check before insert or update on public.portal_requests for each row execute function private.guard_portal_request();
create trigger workspace_audit after insert or update on public.portal_requests for each row execute function private.capture_workspace_event();
create trigger workspace_audit after insert on public.agency_publications for each row execute function private.capture_workspace_event();

create function private.guard_publication() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.audience='student' then
   select student_user_id into new.recipient from public.stay_directory where id=new.booking_id and property_id=new.property_id and confirmed;
 else
   select v.profile_id into new.recipient from public.properties p join public.providers v on v.id=p.provider_id where p.id=new.property_id and v.provider_type in ('landlord','property_manager');
 end if;
 if new.recipient is null then raise exception 'Missing publication recipient'; end if;
 insert into public.account_notifications(recipient,message) values(new.recipient,'New agency document - '||new.title);
 return new;
end $$;
create trigger publication_check before insert on public.agency_publications for each row execute function private.guard_publication();

create function private.notify_hold_deadline() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.summary='Hold deadline passed' and new.queue='payments' then
   insert into public.account_notifications(recipient,message)
   select b.student_user_id,p.name||' - your unpaid hold reached its deadline. Check Bookings for current availability.'
   from public.room_reservations b join public.properties p on p.id=b.property_id
   where b.id=new.record_id::uuid and b.status='held' and b.payment_started_at is null;
 end if;
 return new;
end $$;
create trigger notify_hold_deadline after insert on public.agency_notifications
for each row execute function private.notify_hold_deadline();
