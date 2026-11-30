-- Add tenant booking, academic-session, inventory, and allocation foundations.
-- This migration does not alter legacy Paystack tables or assign rooms at payment.

create unique index if not exists room_types_id_property_id_unique
  on public.room_types (id, property_id);

create unique index if not exists properties_id_university_id_unique
  on public.properties (id, university_id);

create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'draft'
    check (status in ('draft', 'open', 'closed', 'archived')),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_sessions_valid_dates check (ends_on > starts_on),
  constraint academic_sessions_university_name_unique unique (university_id, name),
  constraint academic_sessions_id_university_id_unique unique (id, university_id)
);

create table public.property_rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  room_type_id uuid not null,
  room_code text not null
    check (room_code = btrim(room_code) and length(room_code) between 1 and 80),
  operational_status text not null default 'available'
    check (operational_status in ('available', 'maintenance', 'inactive')),
  created_by_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint property_rooms_property_room_code_unique unique (property_id, room_code),
  constraint property_rooms_room_type_property_fkey
    foreign key (room_type_id, property_id)
    references public.room_types (id, property_id)
    on delete restrict
);

create table public.room_reservations (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references auth.users(id) on delete restrict,
  university_id uuid not null,
  property_id uuid not null,
  room_type_id uuid not null,
  academic_session_id uuid not null,
  session_starts_on date not null,
  session_ends_on date not null,
  status text not null default 'held'
    check (
      status in (
        'held',
        'payment_pending',
        'paid_awaiting_allocation',
        'allocated',
        'expired',
        'cancelled',
        'payment_failed',
        'reconciliation_required'
      )
    ),
  hold_expires_at timestamptz not null,
  payment_started_at timestamptz,
  status_reason text not null default 'Booking hold created'
    check (length(btrim(status_reason)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_reservations_valid_dates check (session_ends_on > session_starts_on),
  constraint room_reservations_property_university_fkey
    foreign key (property_id, university_id)
    references public.properties (id, university_id)
    on delete restrict,
  constraint room_reservations_room_type_property_fkey
    foreign key (room_type_id, property_id)
    references public.room_types (id, property_id)
    on delete restrict,
  constraint room_reservations_session_university_fkey
    foreign key (academic_session_id, university_id)
    references public.academic_sessions (id, university_id)
    on delete restrict
);

create table public.tenant_booking_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.room_reservations(id) on delete restrict,
  provider_reference text not null unique
    check (length(btrim(provider_reference)) between 1 and 200),
  status text not null default 'pending'
    check (status in ('pending', 'uncertain', 'succeeded', 'failed')),
  status_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.room_allocations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique
    references public.room_reservations(id) on delete restrict,
  property_room_id uuid not null
    references public.property_rooms(id) on delete restrict,
  assigned_by_user_id uuid not null
    references auth.users(id) on delete restrict,
  allocated_at timestamptz not null default now()
);

create table public.tenant_booking_state_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.room_reservations(id) on delete restrict,
  from_status text,
  to_status text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_role text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index academic_sessions_university_status_dates_idx
  on public.academic_sessions (university_id, status, starts_on, ends_on);

create index property_rooms_room_type_status_idx
  on public.property_rooms (room_type_id, operational_status);

create index room_reservations_student_created_idx
  on public.room_reservations (student_user_id, created_at desc);

create index room_reservations_property_idx
  on public.room_reservations (property_id);

create index room_reservations_academic_session_idx
  on public.room_reservations (academic_session_id);

create index room_reservations_capacity_idx
  on public.room_reservations (room_type_id, session_starts_on, session_ends_on)
  where status in (
    'held',
    'payment_pending',
    'paid_awaiting_allocation',
    'allocated',
    'reconciliation_required'
  );

create index room_reservations_expiring_holds_idx
  on public.room_reservations (hold_expires_at, room_type_id)
  where status = 'held';

create index tenant_booking_payment_attempts_booking_idx
  on public.tenant_booking_payment_attempts (booking_id, created_at desc);

create unique index tenant_booking_one_unresolved_payment_attempt_idx
  on public.tenant_booking_payment_attempts (booking_id)
  where status in ('pending', 'uncertain');

create index room_allocations_property_room_idx
  on public.room_allocations (property_room_id);

create index tenant_booking_state_events_booking_created_idx
  on public.tenant_booking_state_events (booking_id, created_at desc);

alter table public.academic_sessions enable row level security;
alter table public.property_rooms enable row level security;
alter table public.room_reservations enable row level security;
alter table public.tenant_booking_payment_attempts enable row level security;
alter table public.room_allocations enable row level security;
alter table public.tenant_booking_state_events enable row level security;

create policy "students can read open academic sessions"
on public.academic_sessions
for select
to authenticated
using (
  (
    status = 'open'
    and exists (
      select 1
      from public.profiles profile
      where profile.id = (select auth.uid())
        and profile.role = 'student'
    )
  )
  or (select private.is_admin())
);

create policy "agency admins can manage academic sessions"
on public.academic_sessions
for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "agency admins can manage physical room inventory"
on public.property_rooms
for all
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "students can read their allocated physical room"
on public.property_rooms
for select
to authenticated
using (
  exists (
    select 1
    from public.room_allocations allocation
    join public.room_reservations booking
      on booking.id = allocation.booking_id
    where allocation.property_room_id = property_rooms.id
      and booking.student_user_id = (select auth.uid())
      and booking.status in ('allocated', 'reconciliation_required')
  )
);

create policy "students can read own room reservations"
on public.room_reservations
for select
to authenticated
using (student_user_id = (select auth.uid()) or (select private.is_admin()));

create policy "students and agency admins can read booking payment attempts"
on public.tenant_booking_payment_attempts
for select
to authenticated
using (
  exists (
    select 1
    from public.room_reservations booking
    where booking.id = tenant_booking_payment_attempts.booking_id
      and (
        booking.student_user_id = (select auth.uid())
        or (select private.is_admin())
      )
  )
);

create policy "students and agency admins can read room allocations"
on public.room_allocations
for select
to authenticated
using (
  exists (
    select 1
    from public.room_reservations booking
    where booking.id = room_allocations.booking_id
      and (
        booking.student_user_id = (select auth.uid())
        or (select private.is_admin())
      )
  )
);

create policy "agency admins can read booking state history"
on public.tenant_booking_state_events
for select
to authenticated
using ((select private.is_admin()));

revoke all on public.academic_sessions,
  public.property_rooms,
  public.room_reservations,
  public.tenant_booking_payment_attempts,
  public.room_allocations,
  public.tenant_booking_state_events
from public, anon, authenticated, service_role;

grant select, insert, update, delete on public.academic_sessions,
  public.property_rooms
to authenticated;

grant select on public.room_reservations,
  public.tenant_booking_payment_attempts,
  public.room_allocations,
  public.tenant_booking_state_events
to authenticated;

grant select on public.academic_sessions,
  public.property_rooms,
  public.room_reservations,
  public.tenant_booking_payment_attempts,
  public.room_allocations,
  public.tenant_booking_state_events
to service_role;

create or replace function private.touch_tenant_booking_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function private.touch_tenant_booking_updated_at()
from public, anon, authenticated;

create trigger academic_sessions_touch_updated_at
before update on public.academic_sessions
for each row execute function private.touch_tenant_booking_updated_at();

create trigger property_rooms_touch_updated_at
before update on public.property_rooms
for each row execute function private.touch_tenant_booking_updated_at();

create trigger room_reservations_touch_updated_at
before update on public.room_reservations
for each row execute function private.touch_tenant_booking_updated_at();

create trigger tenant_booking_payment_attempts_touch_updated_at
before update on public.tenant_booking_payment_attempts
for each row execute function private.touch_tenant_booking_updated_at();

create or replace function private.guard_academic_session_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (
    old.university_id is distinct from new.university_id
    or old.starts_on is distinct from new.starts_on
    or old.ends_on is distinct from new.ends_on
  ) and exists (
    select 1
    from public.room_reservations booking
    where booking.academic_session_id = old.id
  ) then
    raise exception 'Academic session institution and dates cannot change after a booking references the session.';
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_academic_session_dates()
from public, anon, authenticated;

create trigger academic_sessions_guard_referenced_dates
before update of university_id, starts_on, ends_on
on public.academic_sessions
for each row execute function private.guard_academic_session_dates();

create or replace function private.has_tenant_booking_capacity(
  p_room_type_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_capacity integer,
  p_include_new_booking boolean
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_capacity >= 0
    and not exists (
      select 1
      from (
        select p_starts_on as probe_date
        union
        select existing.session_starts_on
        from public.room_reservations existing
        where existing.room_type_id = p_room_type_id
          and existing.session_starts_on >= p_starts_on
          and existing.session_starts_on < p_ends_on
          and existing.session_ends_on > p_starts_on
          and (
            existing.status in (
              'payment_pending',
              'paid_awaiting_allocation',
              'allocated',
              'reconciliation_required'
            )
            or (
              existing.status = 'held'
              and existing.hold_expires_at > now()
            )
          )
      ) probes
      where (
        select count(*)
        from public.room_reservations existing
        where existing.room_type_id = p_room_type_id
          and existing.session_starts_on <= probes.probe_date
          and existing.session_ends_on > probes.probe_date
          and (
            existing.status in (
              'payment_pending',
              'paid_awaiting_allocation',
              'allocated',
              'reconciliation_required'
            )
            or (
              existing.status = 'held'
              and existing.hold_expires_at > now()
            )
          )
      ) + case when p_include_new_booking then 1 else 0 end > p_capacity
    );
$function$;

revoke all on function private.has_tenant_booking_capacity(uuid, date, date, integer, boolean)
from public, anon, authenticated;

create or replace function private.guard_physical_room_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room_type_id uuid;
  v_capacity integer;
begin
  if tg_op = 'UPDATE'
     and old.operational_status = 'available'
     and new.operational_status <> 'available'
     and exists (
       select 1
       from public.room_allocations allocation
       join public.room_reservations booking
         on booking.id = allocation.booking_id
       where allocation.property_room_id = old.id
         and booking.status in ('allocated', 'reconciliation_required')
         and booking.session_ends_on > current_date
     ) then
    raise exception 'A physical room with an active allocation cannot be taken out of service.';
  end if;

  if tg_op = 'UPDATE' then
    if old.property_id is distinct from new.property_id
       or old.room_type_id is distinct from new.room_type_id then
      raise exception 'A registered physical room cannot be moved to another property or room type.';
    end if;
  end if;

  v_room_type_id := case when tg_op = 'DELETE' then old.room_type_id else new.room_type_id end;

  perform 1
  from public.room_types room_type
  where room_type.id = v_room_type_id
  for update;

  if tg_op = 'DELETE' then
    select count(*)::integer
    into v_capacity
    from public.property_rooms room
    where room.room_type_id = v_room_type_id
      and room.operational_status = 'available'
      and room.id <> old.id;
  else
    select count(*)::integer
    into v_capacity
    from public.property_rooms room
    where room.room_type_id = v_room_type_id
      and room.operational_status = 'available'
      and room.id <> old.id;

    if new.operational_status = 'available' then
      v_capacity := v_capacity + 1;
    end if;
  end if;

  if not private.has_tenant_booking_capacity(
    v_room_type_id,
    date '0001-01-01',
    date '9999-12-31',
    v_capacity,
    false
  ) then
    raise exception 'This inventory change would reduce room-type capacity below existing bookings.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_physical_room_capacity()
from public, anon, authenticated;

create trigger property_rooms_guard_capacity_update
before update of operational_status, property_id, room_type_id
on public.property_rooms
for each row execute function private.guard_physical_room_capacity();

create trigger property_rooms_guard_capacity_delete
before delete on public.property_rooms
for each row execute function private.guard_physical_room_capacity();

create or replace function private.guard_tenant_booking_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_has_success boolean;
  v_has_active_allocation boolean;
  v_has_pending_attempt boolean;
begin
  if old.student_user_id is distinct from new.student_user_id
     or old.university_id is distinct from new.university_id
     or old.property_id is distinct from new.property_id
     or old.room_type_id is distinct from new.room_type_id
     or old.academic_session_id is distinct from new.academic_session_id
     or old.session_starts_on is distinct from new.session_starts_on
     or old.session_ends_on is distinct from new.session_ends_on
     or old.hold_expires_at is distinct from new.hold_expires_at
     or old.created_at is distinct from new.created_at then
    raise exception 'Booking identity, session dates, and initial hold expiry are immutable.';
  end if;

  if old.payment_started_at is not null
     and old.payment_started_at is distinct from new.payment_started_at then
    raise exception 'The payment initiation timestamp is immutable once set.';
  end if;

  if old.payment_started_at is null
     and new.payment_started_at is not null
     and not (old.status = 'held' and new.status = 'payment_pending') then
    raise exception 'Payment can only start during the held-to-payment_pending transition.';
  end if;

  if new.status_reason is distinct from old.status_reason
     and new.status is not distinct from old.status then
    raise exception 'A booking reason can only change with a state transition.';
  end if;

  if old.status is distinct from new.status then
    if length(btrim(new.status_reason)) not between 1 and 1000 then
      raise exception 'A state transition reason is required.';
    end if;

    if not (
      (old.status = 'held' and new.status in (
        'payment_pending', 'expired', 'cancelled', 'reconciliation_required'
      ))
      or (old.status = 'payment_pending' and new.status in (
        'paid_awaiting_allocation', 'payment_failed', 'reconciliation_required'
      ))
      or (old.status = 'paid_awaiting_allocation' and new.status in (
        'allocated', 'reconciliation_required'
      ))
      or (old.status = 'allocated' and new.status = 'reconciliation_required')
      or (old.status = 'reconciliation_required' and new.status in (
        'paid_awaiting_allocation', 'allocated', 'payment_failed', 'cancelled'
      ))
      or (old.status in ('expired', 'cancelled', 'payment_failed')
          and new.status = 'reconciliation_required')
    ) then
      raise exception 'Unsupported booking state transition: % to %.', old.status, new.status;
    end if;

    if new.status = 'payment_pending' then
      select exists (
        select 1
        from public.tenant_booking_payment_attempts attempt
        where attempt.booking_id = new.id
          and attempt.status in ('pending', 'uncertain')
      ) into v_has_pending_attempt;
      if new.payment_started_at is null or not v_has_pending_attempt then
        raise exception 'A pending payment attempt is required before entering payment_pending.';
      end if;
    end if;

    if new.status = 'expired'
       and (
         new.payment_started_at is not null
         or new.hold_expires_at > clock_timestamp()
       ) then
      raise exception 'Only an uninitiated hold past its expiry may expire.';
    end if;

    if new.status = 'cancelled' and new.payment_started_at is not null then
      raise exception 'A booking cannot be cancelled after payment initiation.';
    end if;

    if new.status = 'paid_awaiting_allocation' then
      select exists (
        select 1
        from public.tenant_booking_payment_attempts attempt
        where attempt.booking_id = new.id
          and attempt.status = 'succeeded'
      ) into v_has_success;
      if not v_has_success then
        raise exception 'A server-verified successful payment is required before allocation.';
      end if;
    end if;

    if new.status = 'allocated' then
      select exists (
        select 1
        from public.room_allocations allocation
        where allocation.booking_id = new.id
      ) into v_has_active_allocation;
      if not v_has_active_allocation then
        raise exception 'An agency room allocation is required before entering allocated.';
      end if;
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_tenant_booking_transition()
from public, anon, authenticated;

create trigger room_reservations_guard_transition
before update on public.room_reservations
for each row execute function private.guard_tenant_booking_transition();

create or replace function private.record_tenant_booking_state_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_role text;
begin
  if coalesce((select auth.role()), '') = 'service_role' then
    v_actor_role := 'service_role';
  elsif (select private.is_admin()) then
    v_actor_role := 'agency_admin';
  elsif exists (
    select 1
    from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.role = 'student'
  ) then
    v_actor_role := 'student';
  else
    v_actor_role := coalesce((select auth.role()), 'database');
  end if;

  if tg_op = 'INSERT' then
    insert into public.tenant_booking_state_events (
      booking_id, from_status, to_status, actor_user_id, actor_role, reason
    )
    values (
      new.id, null, new.status, (select auth.uid()), v_actor_role, new.status_reason
    );
    return new;
  end if;

  if old.status is distinct from new.status then
    insert into public.tenant_booking_state_events (
      booking_id, from_status, to_status, actor_user_id, actor_role, reason
    )
    values (
      new.id, old.status, new.status, (select auth.uid()), v_actor_role, new.status_reason
    );
  end if;

  return new;
end;
$function$;

revoke all on function private.record_tenant_booking_state_event()
from public, anon, authenticated;

create trigger room_reservations_record_initial_state
after insert on public.room_reservations
for each row execute function private.record_tenant_booking_state_event();

create trigger room_reservations_record_state_transition
after update of status on public.room_reservations
for each row execute function private.record_tenant_booking_state_event();

create or replace function private.prevent_tenant_booking_state_event_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  raise exception 'Booking state history is append-only.';
  return null;
end;
$function$;

revoke all on function private.prevent_tenant_booking_state_event_mutation()
from public, anon, authenticated;

create trigger tenant_booking_state_events_append_only
before update or delete on public.tenant_booking_state_events
for each row execute function private.prevent_tenant_booking_state_event_mutation();

create or replace function private.expire_tenant_booking_holds_internal(
  p_room_type_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room_type_id uuid;
  v_expired integer;
  v_total_expired integer := 0;
begin
  for v_room_type_id in
    select distinct booking.room_type_id
    from public.room_reservations booking
    where booking.status = 'held'
      and booking.hold_expires_at <= clock_timestamp()
      and (p_room_type_id is null or booking.room_type_id = p_room_type_id)
    order by booking.room_type_id
  loop
    perform 1
    from public.room_types room_type
    where room_type.id = v_room_type_id
    for update;

    update public.room_reservations booking
    set status = 'expired',
        status_reason = 'Initial five-minute hold expired before payment initiation',
        updated_at = now()
    where booking.room_type_id = v_room_type_id
      and booking.status = 'held'
      and booking.hold_expires_at <= clock_timestamp();

    get diagnostics v_expired = row_count;
    v_total_expired := v_total_expired + v_expired;
  end loop;

  return v_total_expired;
end;
$function$;

revoke all on function private.expire_tenant_booking_holds_internal(uuid)
from public, anon, authenticated;

create or replace function public.expire_tenant_booking_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Service access is required to expire booking holds.';
  end if;

  return private.expire_tenant_booking_holds_internal(null);
end;
$function$;

revoke all on function public.expire_tenant_booking_holds() from public, anon, authenticated;
grant execute on function public.expire_tenant_booking_holds() to service_role;

create or replace function public.create_tenant_booking(
  p_property_id uuid,
  p_room_type_id uuid,
  p_academic_session_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_student_id uuid := (select auth.uid());
  v_student_university_id uuid;
  v_property_id uuid;
  v_university_id uuid;
  v_property_status public.publication_status;
  v_verification_status public.verification_status;
  v_session_university_id uuid;
  v_session_starts_on date;
  v_session_ends_on date;
  v_session_status text;
  v_room_capacity integer;
  v_booking_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'authenticated' or v_student_id is null then
    raise exception 'An authenticated student account is required.';
  end if;

  select profile.university_id
  into v_student_university_id
  from public.profiles profile
  where profile.id = v_student_id
    and profile.role = 'student';

  if not found or v_student_university_id is null then
    raise exception 'Choose your university in your student profile before booking.';
  end if;

  select room_type.property_id
  into v_property_id
  from public.room_types room_type
  where room_type.id = p_room_type_id
  for update;

  if not found or v_property_id <> p_property_id then
    raise exception 'The selected room type does not belong to this property.';
  end if;

  select property.university_id, property.publication_status, property.verification_status
  into v_university_id, v_property_status, v_verification_status
  from public.properties property
  where property.id = p_property_id
  for share;

  if not found
     or v_property_status <> 'published'
     or v_verification_status <> 'verified'
     or v_university_id <> v_student_university_id then
    raise exception 'Choose a published, verified property for your university.';
  end if;

  select session.university_id, session.starts_on, session.ends_on, session.status
  into v_session_university_id, v_session_starts_on, v_session_ends_on, v_session_status
  from public.academic_sessions session
  where session.id = p_academic_session_id
  for share;

  if not found
     or v_session_status <> 'open'
     or v_session_university_id <> v_university_id then
    raise exception 'Choose an open academic session for the selected property university.';
  end if;

  perform private.expire_tenant_booking_holds_internal(p_room_type_id);

  select count(*)::integer
  into v_room_capacity
  from public.property_rooms room
  where room.property_id = p_property_id
    and room.room_type_id = p_room_type_id
    and room.operational_status = 'available';

  if not private.has_tenant_booking_capacity(
    p_room_type_id,
    v_session_starts_on,
    v_session_ends_on,
    v_room_capacity,
    true
  ) then
    raise exception 'No room-type capacity remains for the selected academic session.';
  end if;

  insert into public.room_reservations (
    student_user_id,
    university_id,
    property_id,
    room_type_id,
    academic_session_id,
    session_starts_on,
    session_ends_on,
    status,
    hold_expires_at,
    status_reason
  )
  values (
    v_student_id,
    v_university_id,
    p_property_id,
    p_room_type_id,
    p_academic_session_id,
    v_session_starts_on,
    v_session_ends_on,
    'held',
    clock_timestamp() + interval '5 minutes',
    'Initial five-minute room-type capacity hold created'
  )
  returning id into v_booking_id;

  return v_booking_id;
end;
$function$;

revoke all on function public.create_tenant_booking(uuid, uuid, uuid)
from public, anon, service_role;
grant execute on function public.create_tenant_booking(uuid, uuid, uuid)
to authenticated;

create or replace function public.cancel_tenant_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_student_id uuid := (select auth.uid());
begin
  if coalesce((select auth.role()), '') <> 'authenticated' or v_student_id is null then
    raise exception 'An authenticated student account is required.';
  end if;

  update public.room_reservations booking
  set status = 'cancelled',
      status_reason = 'Student cancelled before payment initiation',
      updated_at = now()
  where booking.id = p_booking_id
    and booking.student_user_id = v_student_id
    and booking.status = 'held'
    and booking.hold_expires_at > clock_timestamp()
    and booking.payment_started_at is null;

  if not found then
    raise exception 'Only your uninitiated held booking can be cancelled.';
  end if;
end;
$function$;

revoke all on function public.cancel_tenant_booking(uuid) from public, anon, service_role;
grant execute on function public.cancel_tenant_booking(uuid) to authenticated;

create or replace function public.start_tenant_booking_payment(
  p_booking_id uuid,
  p_provider_reference text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_booking public.room_reservations%rowtype;
  v_attempt_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required to initiate booking payment.';
  end if;

  if p_provider_reference is null
     or length(btrim(p_provider_reference)) not between 1 and 200 then
    raise exception 'A valid payment reference is required.';
  end if;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  if v_booking.status = 'payment_pending'
     and v_booking.payment_started_at is not null then
    select attempt.id
    into v_attempt_id
    from public.tenant_booking_payment_attempts attempt
    where attempt.booking_id = p_booking_id
      and attempt.provider_reference = p_provider_reference
      and attempt.status = 'pending';

    if found then
      return v_attempt_id;
    end if;
    raise exception 'This booking already has a payment attempt in progress.';
  end if;

  if v_booking.status <> 'held'
     or v_booking.hold_expires_at <= clock_timestamp()
     or v_booking.payment_started_at is not null then
    raise exception 'The booking hold is no longer eligible for payment initiation.';
  end if;

  insert into public.tenant_booking_payment_attempts (
    booking_id, provider_reference, status
  )
  values (p_booking_id, btrim(p_provider_reference), 'pending')
  returning id into v_attempt_id;

  update public.room_reservations
  set status = 'payment_pending',
      payment_started_at = clock_timestamp(),
      status_reason = 'Trusted server initiated payment; retain capacity until outcome is conclusive',
      updated_at = now()
  where id = p_booking_id;

  return v_attempt_id;
end;
$function$;

revoke all on function public.start_tenant_booking_payment(uuid, text)
from public, anon, authenticated;
grant execute on function public.start_tenant_booking_payment(uuid, text)
to service_role;

comment on function public.start_tenant_booking_payment(uuid, text) is
  'Service-role only. Records the payment attempt and retains the capacity hold; it does not initialize Paystack.';

create or replace function public.record_tenant_booking_payment_outcome(
  p_provider_reference text,
  p_outcome text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_booking_id uuid;
  v_booking public.room_reservations%rowtype;
  v_attempt public.tenant_booking_payment_attempts%rowtype;
  v_other_success_count integer;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required to record payment outcomes.';
  end if;

  if p_outcome is null or p_outcome not in ('succeeded', 'failed', 'uncertain') then
    raise exception 'Choose a supported payment outcome.';
  end if;

  if length(coalesce(p_reason, '')) > 1000 then
    raise exception 'Payment outcome details are too long.';
  end if;

  select attempt.booking_id
  into v_booking_id
  from public.tenant_booking_payment_attempts attempt
  where attempt.provider_reference = p_provider_reference;

  if not found then
    raise exception 'Payment attempt not found.';
  end if;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = v_booking_id
  for update;

  select attempt.*
  into v_attempt
  from public.tenant_booking_payment_attempts attempt
  where attempt.provider_reference = p_provider_reference
  for update;

  if v_attempt.status = p_outcome then
    return v_booking_id;
  end if;

  if v_attempt.status in ('succeeded', 'failed')
     and not (v_attempt.status = 'failed' and p_outcome = 'succeeded') then
    raise exception 'A conclusive payment outcome cannot be overwritten.';
  end if;

  update public.tenant_booking_payment_attempts
  set status = p_outcome,
      status_reason = nullif(btrim(coalesce(p_reason, '')), ''),
      updated_at = now()
  where id = v_attempt.id;

  if p_outcome = 'uncertain' then
    if v_booking.status = 'payment_pending' then
      update public.room_reservations
      set status = 'reconciliation_required',
          status_reason = coalesce(
            nullif(btrim(p_reason), ''),
            'Payment outcome is uncertain; retain room-type capacity pending reconciliation'
          ),
          updated_at = now()
      where id = v_booking_id;
    end if;
    return v_booking_id;
  end if;

  if p_outcome = 'failed' then
    select count(*)::integer
    into v_other_success_count
    from public.tenant_booking_payment_attempts attempt
    where attempt.booking_id = v_booking_id
      and attempt.status = 'succeeded';

    if v_other_success_count = 0
       and v_booking.status in ('payment_pending', 'reconciliation_required') then
      update public.room_reservations
      set status = 'payment_failed',
          status_reason = coalesce(
            nullif(btrim(p_reason), ''),
            'Payment failed conclusively; capacity released'
          ),
          updated_at = now()
      where id = v_booking_id;
    end if;
    return v_booking_id;
  end if;

  select count(*)::integer
  into v_other_success_count
  from public.tenant_booking_payment_attempts attempt
  where attempt.booking_id = v_booking_id
    and attempt.status = 'succeeded';

  if v_other_success_count > 1 then
    if v_booking.status <> 'reconciliation_required' then
      update public.room_reservations
      set status = 'reconciliation_required',
          status_reason = 'Multiple successful payment references require agency reconciliation',
          updated_at = now()
      where id = v_booking_id;
    end if;
  elsif v_booking.status in ('payment_pending', 'reconciliation_required') then
    update public.room_reservations
    set status = 'paid_awaiting_allocation',
        status_reason = 'Server-verified payment recorded; awaiting agency room allocation',
        updated_at = now()
    where id = v_booking_id;
  elsif v_booking.status <> 'reconciliation_required' then
    update public.room_reservations
    set status = 'reconciliation_required',
        status_reason = 'Payment succeeded after booking left the payment-pending state; agency review required',
        updated_at = now()
    where id = v_booking_id;
  end if;

  return v_booking_id;
end;
$function$;

revoke all on function public.record_tenant_booking_payment_outcome(text, text, text)
from public, anon, authenticated;
grant execute on function public.record_tenant_booking_payment_outcome(text, text, text)
to service_role;

comment on function public.record_tenant_booking_payment_outcome(text, text, text) is
  'Service-role only. The caller must complete server-side gateway verification before recording succeeded; this function does not verify or call Paystack.';

create or replace function public.resolve_tenant_booking_reconciliation(
  p_booking_id uuid,
  p_resolution text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_booking public.room_reservations%rowtype;
  v_success_count integer;
  v_has_allocation boolean;
begin
  if coalesce((select auth.role()), '') <> 'authenticated'
     or not (select private.is_admin()) then
    raise exception 'Agency administrator access is required.';
  end if;

  if p_resolution is null
     or p_resolution not in ('paid', 'payment_failed', 'cancelled')
     or length(btrim(coalesce(p_reason, ''))) not between 5 and 1000 then
    raise exception 'Choose a supported resolution and provide a reason.';
  end if;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = p_booking_id
  for update;

  if not found or v_booking.status <> 'reconciliation_required' then
    raise exception 'Only a booking requiring reconciliation can be resolved.';
  end if;

  select count(*)::integer
  into v_success_count
  from public.tenant_booking_payment_attempts attempt
  where attempt.booking_id = p_booking_id
    and attempt.status = 'succeeded';

  select exists (
    select 1
    from public.room_allocations allocation
    where allocation.booking_id = p_booking_id
  ) into v_has_allocation;

  if p_resolution = 'paid' and v_success_count <> 1 then
    raise exception 'Resolve the payment reference separately; exactly one verified success is required.';
  end if;

  if p_resolution in ('payment_failed', 'cancelled') and v_success_count > 0 then
    raise exception 'A booking with a verified successful payment cannot be released by this resolution.';
  end if;

  if p_resolution = 'cancelled'
     and (v_booking.payment_started_at is not null or v_success_count > 0) then
    raise exception 'A booking with payment initiation must be resolved as paid or payment_failed.';
  end if;

  if p_resolution in ('payment_failed', 'cancelled') then
    update public.tenant_booking_payment_attempts
    set status = 'failed',
        status_reason = btrim(p_reason),
        updated_at = now()
    where booking_id = p_booking_id
      and status in ('pending', 'uncertain');
  end if;

  update public.room_reservations
  set status = case
        when p_resolution = 'paid' and v_has_allocation then 'allocated'
        when p_resolution = 'paid' then 'paid_awaiting_allocation'
        when p_resolution = 'payment_failed' then 'payment_failed'
        else 'cancelled'
      end,
      status_reason = btrim(p_reason),
      updated_at = now()
  where id = p_booking_id;
end;
$function$;

revoke all on function public.resolve_tenant_booking_reconciliation(uuid, text, text)
from public, anon, service_role;
grant execute on function public.resolve_tenant_booking_reconciliation(uuid, text, text)
to authenticated;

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
  for update;

  if not found or v_room.operational_status <> 'available' then
    raise exception 'The selected physical room is not available for agency allocation.';
  end if;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = new.booking_id;

  if not found
     or v_booking.status <> 'paid_awaiting_allocation'
     or v_booking.property_id <> v_room.property_id
     or v_booking.room_type_id <> v_room.room_type_id then
    raise exception 'Only the paid booking''s matching property and room type can be allocated.';
  end if;

  if exists (
    select 1
    from public.room_allocations allocation
    join public.room_reservations other_booking
      on other_booking.id = allocation.booking_id
    where allocation.property_room_id = new.property_room_id
      and other_booking.id <> new.booking_id
      and other_booking.status in ('allocated', 'reconciliation_required')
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
    raise exception 'This physical room is already allocated for an overlapping academic session.';
  end if;

  if new.assigned_by_user_id is distinct from (select auth.uid())
     or not (select private.is_admin()) then
    raise exception 'Agency administrator identity is required for room allocation.';
  end if;

  return new;
end;
$function$;

revoke all on function private.guard_room_allocation()
from public, anon, authenticated;

create trigger room_allocations_guard_insert
before insert on public.room_allocations
for each row execute function private.guard_room_allocation();

create or replace function public.allocate_tenant_booking_room(
  p_booking_id uuid,
  p_property_room_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_allocation_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'authenticated'
     or not (select private.is_admin()) then
    raise exception 'Agency administrator access is required to allocate a room.';
  end if;

  perform 1
  from public.room_reservations booking
  where booking.id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking not found.';
  end if;

  insert into public.room_allocations (
    booking_id, property_room_id, assigned_by_user_id
  )
  values (p_booking_id, p_property_room_id, (select auth.uid()))
  returning id into v_allocation_id;

  update public.room_reservations
  set status = 'allocated',
      status_reason = 'Agency assigned the physical room',
      updated_at = now()
  where id = p_booking_id
    and status = 'paid_awaiting_allocation';

  if not found then
    raise exception 'Only paid bookings awaiting allocation can be assigned.';
  end if;

  return v_allocation_id;
end;
$function$;

revoke all on function public.allocate_tenant_booking_room(uuid, uuid)
from public, anon, service_role;
grant execute on function public.allocate_tenant_booking_room(uuid, uuid)
to authenticated;
