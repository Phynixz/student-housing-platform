-- Add verified physical-room occupancy without inferring capacity for existing rooms.

create extension if not exists btree_gist with schema extensions;

alter table public.property_rooms
  add column occupancy_arrangement text,
  add column max_occupancy integer,
  add column capacity_verified_at timestamptz,
  add column capacity_verified_by_user_id uuid
    references auth.users(id) on delete set null,
  add constraint property_rooms_verified_capacity_consistent check (
    (
      occupancy_arrangement is null
      and max_occupancy is null
      and capacity_verified_at is null
    )
    or (
      capacity_verified_at is not null
      and occupancy_arrangement is not null
      and max_occupancy is not null
      and (
        (occupancy_arrangement = 'private' and max_occupancy = 1)
        or (occupancy_arrangement = 'shared' and max_occupancy >= 2)
      )
    )
  );

create table public.room_features (
  feature_key text primary key
    check (feature_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  display_name text not null
    check (length(btrim(display_name)) between 1 and 80)
);

insert into public.room_features (feature_key, display_name)
values
  ('self_contained', 'Self-contained'),
  ('furnished', 'Furnished'),
  ('private_bathroom', 'Private bathroom')
on conflict (feature_key) do nothing;

create table public.property_room_features (
  property_room_id uuid not null
    references public.property_rooms(id) on delete restrict,
  feature_key text not null
    references public.room_features(feature_key) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (property_room_id, feature_key)
);

create table public.room_occupancy_slots (
  id uuid primary key default gen_random_uuid(),
  property_room_id uuid not null
    references public.property_rooms(id) on delete restrict,
  slot_number integer not null check (slot_number > 0),
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_occupancy_slots_room_number_unique
    unique (property_room_id, slot_number),
  constraint room_occupancy_slots_id_room_unique
    unique (id, property_room_id)
);

alter table public.room_reservations
  add column property_room_id uuid,
  add column occupancy_slot_id uuid,
  add column idempotency_key text
    check (idempotency_key is null or length(btrim(idempotency_key)) between 8 and 128),
  add column request_fingerprint text
    check (
      request_fingerprint is null
      or length(btrim(request_fingerprint)) between 1 and 200
    ),
  add constraint room_reservations_room_slot_pair check (
    (property_room_id is null) = (occupancy_slot_id is null)
  ),
  add constraint room_reservations_selected_slot_fkey
    foreign key (occupancy_slot_id, property_room_id)
    references public.room_occupancy_slots(id, property_room_id)
    on delete restrict,
  add constraint room_reservations_id_slot_unique
    unique (id, occupancy_slot_id);

create unique index room_reservations_student_idempotency_unique
  on public.room_reservations (student_user_id, idempotency_key)
  where idempotency_key is not null;

create unique index room_reservations_student_session_active_claim_unique
  on public.room_reservations (student_user_id, academic_session_id)
  where status in (
    'held',
    'payment_pending',
    'paid_awaiting_allocation',
    'allocated',
    'reconciliation_required'
  );

alter table public.room_reservations
  add constraint room_reservations_no_overlapping_slot_claim
  exclude using gist (
    occupancy_slot_id with =,
    daterange(session_starts_on, session_ends_on, '[)') with &&
  )
  where (
    occupancy_slot_id is not null
    and status in (
      'held',
      'payment_pending',
      'paid_awaiting_allocation',
      'allocated',
      'reconciliation_required'
    )
  );

alter table public.room_allocations
  alter column assigned_by_user_id drop not null,
  add column occupancy_slot_id uuid,
  add column allocation_source text not null default 'agency'
    check (allocation_source in ('agency', 'automatic')),
  add constraint room_allocations_selected_slot_fkey
    foreign key (occupancy_slot_id, property_room_id)
    references public.room_occupancy_slots(id, property_room_id)
    on delete restrict,
  add constraint room_allocations_booking_slot_fkey
    foreign key (booking_id, occupancy_slot_id)
    references public.room_reservations(id, occupancy_slot_id)
    on delete restrict,
  add constraint room_allocations_automatic_actor_check check (
    allocation_source <> 'automatic' or assigned_by_user_id is null
  );

create index room_occupancy_slots_enabled_room_idx
  on public.room_occupancy_slots (property_room_id, slot_number)
  where is_enabled;

create index room_reservations_room_overlap_idx
  on public.room_reservations using gist (
    property_room_id,
    daterange(session_starts_on, session_ends_on, '[)')
  )
  where (
    property_room_id is not null
    and status in (
      'held',
      'payment_pending',
      'paid_awaiting_allocation',
      'allocated',
      'reconciliation_required'
    )
  );

create table public.property_room_inventory_events (
  id bigint generated always as identity primary key,
  property_room_id uuid not null
    references public.property_rooms(id) on delete restrict,
  actor_kind text not null
    check (actor_kind in ('configured_admin', 'authenticated_admin')),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null
    check (action in ('room_registered', 'capacity_verified', 'room_updated', 'status_changed')),
  before_state jsonb,
  after_state jsonb not null,
  reason text not null
    check (length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index property_room_inventory_events_room_created_idx
  on public.property_room_inventory_events (property_room_id, created_at desc);

create or replace function private.check_room_occupancy_slot_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room_id uuid;
  v_capacity integer;
  v_enabled_slots integer;
begin
  if tg_table_name = 'property_rooms' then
    v_room_id := coalesce(new.id, old.id);
  else
    v_room_id := coalesce(new.property_room_id, old.property_room_id);
  end if;

  select room.max_occupancy
  into v_capacity
  from public.property_rooms room
  where room.id = v_room_id;

  if not found then
    return null;
  end if;

  select count(*)::integer
  into v_enabled_slots
  from public.room_occupancy_slots slot
  where slot.property_room_id = v_room_id
    and slot.is_enabled;

  if v_capacity is null and v_enabled_slots <> 0 then
    raise exception 'Unverified rooms cannot have enabled occupancy slots.';
  end if;

  if v_capacity is not null and v_enabled_slots <> v_capacity then
    raise exception 'Enabled occupancy slots must equal the verified room capacity.';
  end if;

  return null;
end;
$function$;

revoke all on function private.check_room_occupancy_slot_count()
from public, anon, authenticated, service_role;

create constraint trigger property_rooms_capacity_slots_match
after insert or update on public.property_rooms
deferrable initially deferred
for each row execute function private.check_room_occupancy_slot_count();

create constraint trigger room_occupancy_slots_capacity_match
after insert or update or delete on public.room_occupancy_slots
deferrable initially deferred
for each row execute function private.check_room_occupancy_slot_count();

create or replace function private.room_available_slot_count(
  p_room_id uuid,
  p_academic_session_id uuid
)
returns integer
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when room.capacity_verified_at is null
      or room.max_occupancy is null
      or room.operational_status <> 'available'
      or session.status <> 'open'
      or session.ends_on <= current_date
      or property.publication_status <> 'published'
      or property.verification_status <> 'verified'
      or property.university_id <> session.university_id
      or exists (
        select 1
        from public.room_reservations legacy_booking
        where legacy_booking.room_type_id = room.room_type_id
          and legacy_booking.occupancy_slot_id is null
          and legacy_booking.status in (
            'held',
            'payment_pending',
            'paid_awaiting_allocation',
            'allocated',
            'reconciliation_required'
          )
          and (
            legacy_booking.status <> 'held'
            or legacy_booking.payment_started_at is not null
            or legacy_booking.hold_expires_at > statement_timestamp()
          )
          and daterange(
            legacy_booking.session_starts_on,
            legacy_booking.session_ends_on,
            '[)'
          ) && daterange(session.starts_on, session.ends_on, '[)')
      )
    then 0
    else (
      select count(*)::integer
      from public.room_occupancy_slots slot
      where slot.property_room_id = room.id
        and slot.is_enabled
        and not exists (
          select 1
          from public.room_reservations claim
          where claim.occupancy_slot_id = slot.id
            and claim.status in (
              'held',
              'payment_pending',
              'paid_awaiting_allocation',
              'allocated',
              'reconciliation_required'
            )
            and (
              claim.status <> 'held'
              or claim.payment_started_at is not null
              or claim.hold_expires_at > statement_timestamp()
            )
            and daterange(
              claim.session_starts_on,
              claim.session_ends_on,
              '[)'
            ) && daterange(session.starts_on, session.ends_on, '[)')
        )
    )
  end
  from public.property_rooms room
  join public.properties property on property.id = room.property_id
  join public.academic_sessions session on session.id = p_academic_session_id
  where room.id = p_room_id;
$function$;

revoke all on function private.room_available_slot_count(uuid, uuid)
from public, anon, authenticated, service_role;

create or replace function public.get_public_room_inventory_summary(
  p_property_ids uuid[] default null,
  p_academic_session_id uuid default null
)
returns table (
  room_type_id uuid,
  total_rooms integer,
  available_rooms integer,
  verified_capacity integer,
  availability_updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  with visible_room_types as (
    select room_type.id, room_type.property_id
    from public.room_types room_type
    join public.properties property on property.id = room_type.property_id
    where property.publication_status = 'published'
      and property.verification_status = 'verified'
      and (
        p_property_ids is null
        or property.id = any(p_property_ids)
      )
  ),
  room_summary as (
    select
      room.room_type_id,
      count(*)::integer as total_rooms,
      count(*) filter (
        where exists (
          select 1
          from public.academic_sessions session
          where session.university_id = property.university_id
            and session.status = 'open'
            and session.ends_on > current_date
            and (
              p_academic_session_id is null
              or session.id = p_academic_session_id
            )
            and private.room_available_slot_count(room.id, session.id) > 0
        )
      )::integer as available_rooms,
      case
        when count(distinct room.max_occupancy) = 1
          then min(room.max_occupancy)::integer
        else null
      end as verified_capacity
    from public.property_rooms room
    join public.properties property on property.id = room.property_id
    join visible_room_types visible_type
      on visible_type.id = room.room_type_id
    where room.capacity_verified_at is not null
      and room.max_occupancy is not null
    group by room.room_type_id, property.university_id
  )
  select
    visible_type.id,
    coalesce(summary.total_rooms, 0),
    coalesce(summary.available_rooms, 0),
    summary.verified_capacity,
    statement_timestamp()
  from visible_room_types visible_type
  left join room_summary summary on summary.room_type_id = visible_type.id;
$function$;

revoke all on function public.get_public_room_inventory_summary(uuid[], uuid)
from public, anon, authenticated, service_role;
grant execute on function public.get_public_room_inventory_summary(uuid[], uuid)
to anon, authenticated, service_role;

create or replace function public.get_available_physical_rooms(
  p_academic_session_id uuid,
  p_property_ids uuid[] default null
)
returns table (
  property_id uuid,
  room_id uuid,
  room_type_id uuid,
  room_code text,
  occupancy_arrangement text,
  max_occupancy integer,
  available_units integer,
  feature_keys text[]
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    room.property_id,
    room.id,
    room.room_type_id,
    room.room_code,
    room.occupancy_arrangement,
    room.max_occupancy,
    private.room_available_slot_count(room.id, session.id),
    coalesce(
      array_agg(feature.feature_key order by feature.feature_key)
        filter (where feature.feature_key is not null),
      array[]::text[]
    )
  from public.property_rooms room
  join public.properties property on property.id = room.property_id
  join public.academic_sessions session
    on session.id = p_academic_session_id
    and session.university_id = property.university_id
  left join public.property_room_features room_feature
    on room_feature.property_room_id = room.id
  left join public.room_features feature
    on feature.feature_key = room_feature.feature_key
  where room.capacity_verified_at is not null
    and room.operational_status = 'available'
    and session.status = 'open'
    and session.ends_on > current_date
    and property.publication_status = 'published'
    and property.verification_status = 'verified'
    and (
      coalesce((select auth.role()), '') = 'service_role'
      or (
        coalesce((select auth.role()), '') = 'authenticated'
        and exists (
          select 1
          from public.profiles profile
          where profile.id = (select auth.uid())
            and profile.role = 'student'
        )
      )
    )
    and (
      p_property_ids is null
      or room.property_id = any(p_property_ids)
    )
    and private.room_available_slot_count(room.id, session.id) > 0
  group by
    room.property_id,
    room.id,
    room.room_type_id,
    room.room_code,
    room.occupancy_arrangement,
    room.max_occupancy,
    session.id
  order by room.property_id, room.room_type_id, room.room_code;
$function$;

revoke all on function public.get_available_physical_rooms(uuid, uuid[])
from public, anon, authenticated, service_role;
grant execute on function public.get_available_physical_rooms(uuid, uuid[])
to authenticated, service_role;

create or replace function private.write_property_room_inventory_event(
  p_room_id uuid,
  p_action text,
  p_before_state jsonb,
  p_after_state jsonb,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.property_room_inventory_events (
    property_room_id,
    actor_kind,
    actor_user_id,
    action,
    before_state,
    after_state,
    reason
  )
  values (
    p_room_id,
    case
      when coalesce((select auth.role()), '') = 'authenticated'
        then 'authenticated_admin'
      else 'configured_admin'
    end,
    (select auth.uid()),
    p_action,
    p_before_state,
    p_after_state,
    p_reason
  );
end;
$function$;

revoke all on function private.write_property_room_inventory_event(uuid, text, jsonb, jsonb, text)
from public, anon, authenticated, service_role;

create or replace function public.register_verified_property_room(
  p_room_type_id uuid,
  p_room_code text,
  p_operational_status text,
  p_occupancy_arrangement text,
  p_max_occupancy integer,
  p_feature_keys text[] default array[]::text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_property_id uuid;
  v_room_id uuid;
  v_feature_key text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_room_type_id is null
     or p_room_code is null
     or p_room_code <> btrim(p_room_code)
     or length(p_room_code) not between 1 and 80
     or p_operational_status is null
     or p_operational_status not in ('available', 'maintenance', 'inactive')
     or p_occupancy_arrangement is null
     or p_occupancy_arrangement not in ('private', 'shared')
     or p_max_occupancy is null
     or not (
       (p_occupancy_arrangement = 'private' and p_max_occupancy = 1)
       or (p_occupancy_arrangement = 'shared' and p_max_occupancy >= 2)
     ) then
    raise exception 'Provide a real room, a valid status, and verified private/shared occupancy.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_feature_keys, array[]::text[]))
      as requested_feature(feature_key)
    where not exists (
      select 1
      from public.room_features feature
      where feature.feature_key = requested_feature.feature_key
    )
  ) then
    raise exception 'Choose only supported room features.';
  end if;

  select room_type.property_id
  into v_property_id
  from public.room_types room_type
  join public.properties property on property.id = room_type.property_id
  where room_type.id = p_room_type_id
    and property.publication_status = 'published'
    and property.verification_status = 'verified'
  for share of room_type, property;

  if not found then
    raise exception 'Rooms can only be registered for an approved property and existing room type.';
  end if;

  insert into public.property_rooms (
    property_id,
    room_type_id,
    room_code,
    operational_status,
    occupancy_arrangement,
    max_occupancy,
    capacity_verified_at,
    capacity_verified_by_user_id
  )
  values (
    v_property_id,
    p_room_type_id,
    p_room_code,
    p_operational_status,
    p_occupancy_arrangement,
    p_max_occupancy,
    clock_timestamp(),
    (select auth.uid())
  )
  returning id into v_room_id;

  insert into public.room_occupancy_slots (property_room_id, slot_number)
  select v_room_id, slot.slot_number
  from generate_series(1, p_max_occupancy) as slot(slot_number);

  insert into public.property_room_features (property_room_id, feature_key)
  select v_room_id, requested_features.feature_key
  from (
    select distinct unnest(coalesce(p_feature_keys, array[]::text[])) as feature_key
  ) requested_features;

  perform private.write_property_room_inventory_event(
    v_room_id,
    'room_registered',
    null,
    jsonb_build_object(
      'room_type_id', p_room_type_id,
      'room_code', p_room_code,
      'operational_status', p_operational_status,
      'occupancy_arrangement', p_occupancy_arrangement,
      'max_occupancy', p_max_occupancy,
      'feature_keys', coalesce(p_feature_keys, array[]::text[])
    ),
    'Agency registered a real physical room and verified its occupancy.'
  );

  return v_room_id;
end;
$function$;

revoke all on function public.register_verified_property_room(uuid, text, text, text, integer, text[])
from public, anon, authenticated;
grant execute on function public.register_verified_property_room(uuid, text, text, text, integer, text[])
to service_role;

create or replace function public.update_verified_property_room(
  p_room_id uuid,
  p_occupancy_arrangement text,
  p_max_occupancy integer,
  p_feature_keys text[] default array[]::text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room public.property_rooms%rowtype;
  v_before_state jsonb;
  v_existing_features text[];
  v_changed_capacity boolean;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_room_id is null
     or p_occupancy_arrangement is null
     or p_occupancy_arrangement not in ('private', 'shared')
     or p_max_occupancy is null
     or not (
       (p_occupancy_arrangement = 'private' and p_max_occupancy = 1)
       or (p_occupancy_arrangement = 'shared' and p_max_occupancy >= 2)
     ) then
    raise exception 'Provide a valid private/shared occupancy arrangement and capacity.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_feature_keys, array[]::text[]))
      as requested_feature(feature_key)
    where not exists (
      select 1 from public.room_features feature
      where feature.feature_key = requested_feature.feature_key
    )
  ) then
    raise exception 'Choose only supported room features.';
  end if;

  select room.*
  into v_room
  from public.property_rooms room
  where room.id = p_room_id
  for update;

  if not found then
    raise exception 'Physical room not found.';
  end if;

  v_changed_capacity :=
    v_room.max_occupancy is distinct from p_max_occupancy
    or v_room.occupancy_arrangement is distinct from p_occupancy_arrangement;

  if v_changed_capacity and exists (
    select 1
    from public.room_reservations booking
    where booking.occupancy_slot_id in (
      select slot.id
      from public.room_occupancy_slots slot
      where slot.property_room_id = p_room_id
    )
      and booking.status in (
        'held',
        'payment_pending',
        'paid_awaiting_allocation',
        'allocated',
        'reconciliation_required'
      )
      and (
        booking.status <> 'held'
        or booking.payment_started_at is not null
        or booking.hold_expires_at > clock_timestamp()
      )
  ) then
    raise exception 'Room occupancy cannot change while an active booking claims one of its slots.';
  end if;

  select coalesce(array_agg(room_feature.feature_key order by room_feature.feature_key), array[]::text[])
  into v_existing_features
  from public.property_room_features room_feature
  where room_feature.property_room_id = p_room_id;

  v_before_state := jsonb_build_object(
    'operational_status', v_room.operational_status,
    'occupancy_arrangement', v_room.occupancy_arrangement,
    'max_occupancy', v_room.max_occupancy,
    'capacity_verified_at', v_room.capacity_verified_at,
    'feature_keys', v_existing_features
  );

  update public.property_rooms
  set occupancy_arrangement = p_occupancy_arrangement,
      max_occupancy = p_max_occupancy,
      capacity_verified_at = coalesce(capacity_verified_at, clock_timestamp()),
      capacity_verified_by_user_id = coalesce(
        capacity_verified_by_user_id,
        (select auth.uid())
      )
  where id = p_room_id;

  insert into public.room_occupancy_slots (property_room_id, slot_number, is_enabled)
  select p_room_id, slot.slot_number, true
  from generate_series(1, p_max_occupancy) as slot(slot_number)
  on conflict (property_room_id, slot_number)
  do update set is_enabled = true, updated_at = clock_timestamp();

  update public.room_occupancy_slots
  set is_enabled = false,
      updated_at = clock_timestamp()
  where property_room_id = p_room_id
    and slot_number > p_max_occupancy
    and is_enabled;

  delete from public.property_room_features
  where property_room_id = p_room_id;

  insert into public.property_room_features (property_room_id, feature_key)
  select p_room_id, requested_features.feature_key
  from (
    select distinct unnest(coalesce(p_feature_keys, array[]::text[])) as feature_key
  ) requested_features;

  perform private.write_property_room_inventory_event(
    p_room_id,
    case when v_room.capacity_verified_at is null
      then 'capacity_verified'
      else 'room_updated'
    end,
    v_before_state,
    jsonb_build_object(
      'operational_status', v_room.operational_status,
      'occupancy_arrangement', p_occupancy_arrangement,
      'max_occupancy', p_max_occupancy,
      'capacity_verified_at', coalesce(v_room.capacity_verified_at, clock_timestamp()),
      'feature_keys', coalesce(p_feature_keys, array[]::text[])
    ),
    'Agency verified or updated the physical room occupancy and features.'
  );
end;
$function$;

revoke all on function public.update_verified_property_room(uuid, text, integer, text[])
from public, anon, authenticated;
grant execute on function public.update_verified_property_room(uuid, text, integer, text[])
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
declare
  v_room public.property_rooms%rowtype;
  v_before_state jsonb;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;

  if p_operational_status is null
     or p_operational_status not in ('available', 'maintenance', 'inactive') then
    raise exception 'Choose an available, maintenance, or inactive room status.';
  end if;

  select room.*
  into v_room
  from public.property_rooms room
  where room.id = p_room_id
  for update;

  if not found then
    raise exception 'Physical room not found.';
  end if;

  if p_operational_status <> 'available'
     and p_operational_status <> v_room.operational_status
     and (
       exists (
         select 1
         from public.room_reservations booking
         where (
           booking.property_room_id = p_room_id
           or (
             booking.room_type_id = v_room.room_type_id
             and booking.occupancy_slot_id is null
           )
         )
           and booking.status in (
             'held',
             'payment_pending',
             'paid_awaiting_allocation',
             'allocated',
             'reconciliation_required'
           )
           and (
             booking.status <> 'held'
             or booking.payment_started_at is not null
             or booking.hold_expires_at > clock_timestamp()
           )
       )
     ) then
    raise exception 'A room with an active or unresolved legacy booking cannot be taken out of service.';
  end if;

  v_before_state := jsonb_build_object(
    'operational_status', v_room.operational_status,
    'occupancy_arrangement', v_room.occupancy_arrangement,
    'max_occupancy', v_room.max_occupancy
  );

  update public.property_rooms
  set operational_status = p_operational_status
  where id = p_room_id;

  if p_operational_status is distinct from v_room.operational_status then
    perform private.write_property_room_inventory_event(
      p_room_id,
      'status_changed',
      v_before_state,
      jsonb_build_object(
        'operational_status', p_operational_status,
        'occupancy_arrangement', v_room.occupancy_arrangement,
        'max_occupancy', v_room.max_occupancy
      ),
      'Agency changed the physical room operational status.'
    );
  end if;
end;
$function$;

revoke all on function public.set_property_room_status(uuid, text)
from public, anon, authenticated;
grant execute on function public.set_property_room_status(uuid, text)
to service_role;

create or replace function public.create_exact_room_hold(
  p_property_room_id uuid,
  p_academic_session_id uuid,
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
  v_session public.academic_sessions%rowtype;
  v_room public.property_rooms%rowtype;
  v_property public.properties%rowtype;
  v_slot_id uuid;
  v_booking_id uuid;
  v_existing_fingerprint text;
  v_fingerprint text;
begin
  if coalesce((select auth.role()), '') <> 'authenticated' or v_student_id is null then
    raise exception 'An authenticated student account is required.';
  end if;

  if p_property_room_id is null
     or p_academic_session_id is null
     or p_idempotency_key is null
     or p_idempotency_key <> btrim(p_idempotency_key)
     or length(p_idempotency_key) not between 8 and 128 then
    raise exception 'Provide a physical room, an academic session, and an 8 to 128 character idempotency key.';
  end if;

  select profile.university_id
  into v_student_university_id
  from public.profiles profile
  where profile.id = v_student_id
    and profile.role = 'student';

  if not found or v_student_university_id is null then
    raise exception 'Choose your university in your student profile before booking.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_student_id::text || '|' || p_academic_session_id::text, 0)
  );

  v_fingerprint :=
    v_student_id::text || '|' ||
    p_property_room_id::text || '|' ||
    p_academic_session_id::text;

  select booking.id, booking.request_fingerprint
  into v_booking_id, v_existing_fingerprint
  from public.room_reservations booking
  where booking.student_user_id = v_student_id
    and booking.idempotency_key = p_idempotency_key;

  if found then
    if v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'This idempotency key was already used for a different room or session.';
    end if;
    return v_booking_id;
  end if;

  select session.*
  into v_session
  from public.academic_sessions session
  where session.id = p_academic_session_id
  for share;

  if not found
     or v_session.status <> 'open'
     or v_session.ends_on <= current_date
     or v_session.university_id <> v_student_university_id then
    raise exception 'Choose an open, current academic session for your institution.';
  end if;

  select room.*
  into v_room
  from public.property_rooms room
  where room.id = p_property_room_id
  for share;

  if not found
     or v_room.capacity_verified_at is null
     or v_room.max_occupancy is null
     or v_room.operational_status <> 'available' then
    raise exception 'The selected physical room is not verified and available.';
  end if;

  select property.*
  into v_property
  from public.properties property
  where property.id = v_room.property_id
  for share;

  if not found
     or v_property.publication_status <> 'published'
     or v_property.verification_status <> 'verified'
     or v_property.university_id <> v_student_university_id
     or v_property.university_id <> v_session.university_id then
    raise exception 'Choose a published, verified room for your institution.';
  end if;

  with expired as (
    select candidate.id
    from public.room_reservations candidate
    where (candidate.room_type_id = v_room.room_type_id
           or (candidate.student_user_id = v_student_id
               and candidate.academic_session_id = v_session.id))
      and candidate.status = 'held'
      and candidate.payment_started_at is null
      and candidate.hold_expires_at <= clock_timestamp()
    order by candidate.id
    for update
  )
  update public.room_reservations booking
  set status = 'expired',
      status_reason = 'Initial five-minute hold expired before payment initiation',
      updated_at = clock_timestamp()
  from expired
  where booking.id = expired.id
    and booking.status = 'held'
    and booking.payment_started_at is null
    and booking.hold_expires_at <= clock_timestamp();

  if exists (
    select 1
    from public.room_reservations booking
    where booking.student_user_id = v_student_id
      and booking.academic_session_id = v_session.id
      and booking.status in (
        'held', 'payment_pending', 'paid_awaiting_allocation',
        'allocated', 'reconciliation_required'
      )
  ) then
    raise exception 'You already have an active room claim for this academic session.';
  end if;

  select slot.id
  into v_slot_id
  from public.room_occupancy_slots slot
  where slot.property_room_id = v_room.id
    and slot.is_enabled
    and not exists (
      select 1
      from public.room_reservations claim
      where claim.occupancy_slot_id = slot.id
        and claim.status in (
          'held',
          'payment_pending',
          'paid_awaiting_allocation',
          'allocated',
          'reconciliation_required'
        )
        and (
          claim.status <> 'held'
          or claim.payment_started_at is not null
          or claim.hold_expires_at > clock_timestamp()
        )
        and daterange(
          claim.session_starts_on,
          claim.session_ends_on,
          '[)'
        ) && daterange(v_session.starts_on, v_session.ends_on, '[)')
    )
    and not exists (
      select 1
      from public.room_reservations legacy_booking
      where legacy_booking.room_type_id = v_room.room_type_id
        and legacy_booking.occupancy_slot_id is null
        and legacy_booking.status in (
          'held',
          'payment_pending',
          'paid_awaiting_allocation',
          'allocated',
          'reconciliation_required'
        )
        and (
          legacy_booking.status <> 'held'
          or legacy_booking.payment_started_at is not null
          or legacy_booking.hold_expires_at > clock_timestamp()
        )
        and daterange(
          legacy_booking.session_starts_on,
          legacy_booking.session_ends_on,
          '[)'
        ) && daterange(v_session.starts_on, v_session.ends_on, '[)')
    )
  order by slot.slot_number
  limit 1
  for update of slot skip locked;

  if v_slot_id is null then
    raise exception 'No verified occupancy unit remains in the selected physical room for this session.';
  end if;

  begin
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
      status_reason,
      property_room_id,
      occupancy_slot_id,
      idempotency_key,
      request_fingerprint
    )
    values (
      v_student_id,
      v_property.university_id,
      v_room.property_id,
      v_room.room_type_id,
      v_session.id,
      v_session.starts_on,
      v_session.ends_on,
      'held',
      clock_timestamp() + interval '5 minutes',
      'Initial five-minute exact-room occupancy hold created',
      v_room.id,
      v_slot_id,
      p_idempotency_key,
      v_fingerprint
    )
    returning id into v_booking_id;
  exception when unique_violation then
    select booking.id, booking.request_fingerprint
    into v_booking_id, v_existing_fingerprint
    from public.room_reservations booking
    where booking.student_user_id = v_student_id
      and booking.idempotency_key = p_idempotency_key;

    if not found then
      raise exception 'You already have an active room claim for this academic session.';
    elsif v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'The idempotency key conflicts with a different booking request.';
    end if;
  end;

  return v_booking_id;
end;
$function$;

revoke all on function public.create_exact_room_hold(uuid, uuid, text)
from public, anon, service_role;
grant execute on function public.create_exact_room_hold(uuid, uuid, text)
to authenticated;

create or replace function public.get_own_exact_room_booking(p_booking_id uuid)
returns table (
  booking_id uuid,
  property_id uuid,
  property_name text,
  room_id uuid,
  room_code text,
  room_type_name text,
  academic_session_id uuid,
  session_name text,
  status text,
  hold_expires_at timestamptz,
  payment_started_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select booking.id, property.id, property.name, room.id, room.room_code,
    room_type.name, session.id, session.name,
    case when booking.status = 'held'
              and booking.payment_started_at is null
              and booking.hold_expires_at <= statement_timestamp()
      then 'expired' else booking.status end,
    booking.hold_expires_at, booking.payment_started_at
  from public.room_reservations booking
  join public.property_rooms room on room.id = booking.property_room_id
  join public.room_types room_type on room_type.id = booking.room_type_id
  join public.properties property on property.id = booking.property_id
  join public.academic_sessions session on session.id = booking.academic_session_id
  where booking.id = p_booking_id
    and booking.student_user_id = (select auth.uid())
    and coalesce((select auth.role()), '') = 'authenticated';
$function$;

revoke all on function public.get_own_exact_room_booking(uuid)
from public, anon, service_role;
grant execute on function public.get_own_exact_room_booking(uuid)
to authenticated;

create or replace function public.get_own_exact_room_booking_by_key(
  p_property_room_id uuid, p_academic_session_id uuid, p_idempotency_key text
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
    and booking.academic_session_id = p_academic_session_id
    and booking.idempotency_key = p_idempotency_key;
$function$;

revoke all on function public.get_own_exact_room_booking_by_key(uuid, uuid, text)
from public, anon, service_role;
grant execute on function public.get_own_exact_room_booking_by_key(uuid, uuid, text)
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

  return new;
end;
$function$;

create or replace function public.allocate_exact_room_for_paid_booking(
  p_booking_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_initial_booking public.room_reservations%rowtype;
  v_booking public.room_reservations%rowtype;
  v_allocation_id uuid;
  v_success_count integer;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required for automatic room allocation.';
  end if;

  select booking.*
  into v_initial_booking
  from public.room_reservations booking
  where booking.id = p_booking_id;

  if not found or v_initial_booking.occupancy_slot_id is null then
    raise exception 'Only exact-room bookings can be automatically allocated.';
  end if;

  perform 1
  from public.academic_sessions session
  where session.id = v_initial_booking.academic_session_id
  for share;

  perform 1
  from public.property_rooms room
  where room.id = v_initial_booking.property_room_id
  for share;

  perform 1
  from public.room_occupancy_slots slot
  where slot.id = v_initial_booking.occupancy_slot_id
    and slot.property_room_id = v_initial_booking.property_room_id
  for update;

  select booking.*
  into v_booking
  from public.room_reservations booking
  where booking.id = p_booking_id
  for update;

  if v_booking.status not in ('paid_awaiting_allocation', 'allocated') then
    raise exception 'Only a server-verified successful payment can be allocated.';
  end if;

  select count(*)::integer
  into v_success_count
  from public.tenant_booking_payment_attempts attempt
  where attempt.booking_id = p_booking_id
    and attempt.status = 'succeeded';

  if v_success_count <> 1 then
    raise exception 'Exactly one successful payment attempt is required for automatic allocation.';
  end if;

  select allocation.id
  into v_allocation_id
  from public.room_allocations allocation
  where allocation.booking_id = p_booking_id;

  if found then
    if not exists (
      select 1
      from public.room_allocations allocation
      where allocation.id = v_allocation_id
        and allocation.property_room_id = v_booking.property_room_id
        and allocation.occupancy_slot_id = v_booking.occupancy_slot_id
        and allocation.allocation_source = 'automatic'
    ) then
      raise exception 'An existing allocation does not match the exact room selected by this booking.';
    end if;

    if v_booking.status = 'paid_awaiting_allocation' then
      update public.room_reservations
      set status = 'allocated',
          status_reason = 'Verified payment automatically allocated the exact selected room.',
          updated_at = clock_timestamp()
      where id = p_booking_id;
    end if;
    return v_allocation_id;
  end if;

  if v_booking.status <> 'paid_awaiting_allocation' then
    raise exception 'The booking has not reached the paid allocation state.';
  end if;

  insert into public.room_allocations (
    booking_id,
    property_room_id,
    occupancy_slot_id,
    assigned_by_user_id,
    allocation_source
  )
  values (
    v_booking.id,
    v_booking.property_room_id,
    v_booking.occupancy_slot_id,
    null,
    'automatic'
  )
  returning id into v_allocation_id;

  update public.room_reservations
  set status = 'allocated',
      status_reason = 'Verified payment automatically allocated the exact selected room.',
      updated_at = clock_timestamp()
  where id = p_booking_id;

  return v_allocation_id;
end;
$function$;

revoke all on function public.allocate_exact_room_for_paid_booking(uuid)
from public, anon, authenticated;
grant execute on function public.allocate_exact_room_for_paid_booking(uuid)
to service_role;

revoke all on function public.create_tenant_booking(uuid, uuid, uuid)
from public, anon, authenticated, service_role;

revoke all on function public.register_property_room(uuid, text, text)
from public, anon, authenticated, service_role;

revoke all on function public.allocate_tenant_booking_room(uuid, uuid)
from public, anon, authenticated, service_role;

revoke insert, update, delete on public.property_rooms from authenticated;
grant select on public.property_rooms to authenticated;

revoke all on public.room_features,
  public.property_room_features,
  public.room_occupancy_slots,
  public.property_room_inventory_events
from public, anon, authenticated, service_role;

grant select on public.room_features,
  public.property_room_features,
  public.room_occupancy_slots,
  public.property_room_inventory_events
to service_role;

notify pgrst, 'reload schema';
