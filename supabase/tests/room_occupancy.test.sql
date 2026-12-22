begin;

select plan(65);

insert into public.universities (id, name, slug, city, state)
values (
  '10000000-0000-4000-8000-000000000001',
  'Occupancy Test University',
  'occupancy-test-university',
  'Malete',
  'Kwara'
);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('20000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'inventory-provider@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'student-one@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'student-two@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'student-three@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'student-four@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'student-five@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000007', 'authenticated', 'authenticated', 'inventory-admin@example.test', '', now());

update public.profiles set role = 'admin' where id = '20000000-0000-4000-8000-000000000007';

update public.profiles
set university_id = '10000000-0000-4000-8000-000000000001'
where id in (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000004',
  '20000000-0000-4000-8000-000000000005',
  '20000000-0000-4000-8000-000000000006'
);

insert into public.providers (id, profile_id, provider_type, verification_status, display_name)
values (
  '30000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'landlord',
  'verified',
  'Occupancy Test Provider'
);

insert into public.properties (
  id, provider_id, university_id, name, slug, area,
  verification_status, publication_status
)
values (
  '40000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Occupancy Test Property',
  'occupancy-test-property',
  'Malete',
  'verified',
  'published'
);

insert into public.room_types (id, property_id, name, annual_rent, capacity)
values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Private', 100000, 1),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'Shared', 80000, 4),
  ('50000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000001', 'Legacy', 70000, 2);

insert into public.property_images (property_id, storage_path)
values ('40000000-0000-4000-8000-000000000001', 'test/occupancy.jpg');

insert into public.academic_sessions (
  id, university_id, name, starts_on, ends_on, status
)
values
  (
    '60000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'First test session',
    current_date + 30,
    current_date + 90,
    'open'
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'Second test session',
    current_date + 90,
    current_date + 150,
    'open'
  );

insert into public.property_rooms (
  id, property_id, room_type_id, room_code, operational_status
)
values (
  '70000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000003',
  'L-01',
  'available'
);

create temporary table occupancy_test_rooms (
  label text primary key,
  room_id uuid not null
) on commit drop;

create temporary table occupancy_test_bookings (
  label text primary key,
  booking_id uuid not null
) on commit drop;

select set_config('request.jwt.claim.role', 'service_role', true);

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
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000003',
  '60000000-0000-4000-8000-000000000001',
  current_date + 30,
  current_date + 90,
  'payment_pending',
  now() + interval '5 minutes',
  'Legacy fixture with no physical-room binding'
);

select throws_ok(
  $$select public.register_verified_property_room(
    '50000000-0000-4000-8000-000000000001',
    'P-BAD',
    'available',
    'private',
    2,
    array[]::text[]
  )$$,
  'P0001',
  'Provide a real room, a valid status, and verified private/shared occupancy.',
  'private room capacity cannot exceed one'
);

insert into occupancy_test_rooms (label, room_id)
values (
  'private',
  public.register_verified_property_room(
    '50000000-0000-4000-8000-000000000001',
    'P-01',
    'available',
    'private',
    1,
    array['furnished']::text[]
  )
);

insert into occupancy_test_rooms (label, room_id)
values (
  'shared',
  public.register_verified_property_room(
    '50000000-0000-4000-8000-000000000002',
    'S-01',
    'available',
    'shared',
    2,
    array['self_contained', 'private_bathroom']::text[]
  )
);

insert into occupancy_test_rooms (label, room_id)
values (
  'legacy',
  public.register_verified_property_room(
    '50000000-0000-4000-8000-000000000003',
    'L-02',
    'available',
    'shared',
    2,
    array[]::text[]
  )
);

insert into occupancy_test_rooms (label, room_id)
values (
  'expired',
  public.register_verified_property_room(
    '50000000-0000-4000-8000-000000000001',
    'P-02',
    'available',
    'private',
    1,
    array[]::text[]
  )
);

select is(
  (
    select count(*)::integer
    from public.room_occupancy_slots slot
    where slot.property_room_id = (select room_id from occupancy_test_rooms where label = 'private')
      and slot.is_enabled
  ),
  1,
  'private room creates exactly one occupancy token'
);

select is(
  (
    select count(*)::integer
    from public.room_occupancy_slots slot
    where slot.property_room_id = (select room_id from occupancy_test_rooms where label = 'shared')
      and slot.is_enabled
  ),
  2,
  'shared room creates one token per verified occupant'
);

select matches(
  pg_get_functiondef(
    'public.create_exact_room_hold(uuid,uuid,text)'::regprocedure
  ),
  'skip locked',
  'hold creation skips occupancy tokens already locked by concurrent requests'
);

select is(
  (
    select total_rooms
    from public.get_public_room_inventory_summary(
      array['40000000-0000-4000-8000-000000000001']::uuid[],
      '60000000-0000-4000-8000-000000000001'
    )
    where room_type_id = '50000000-0000-4000-8000-000000000003'
  ),
  1,
  'inventory summary excludes unverified physical room records'
);

select is(
  (
    select count(*)::integer
    from public.get_available_physical_rooms(
      '60000000-0000-4000-8000-000000000001',
      array['40000000-0000-4000-8000-000000000001']::uuid[]
    )
  ),
  3,
  'public exact-room inventory exposes verified rooms with unclaimed tokens only'
);

select ok(
  has_function_privilege('anon', 'public.get_public_open_academic_sessions(uuid)', 'execute'),
  'anonymous visitors may read public open sessions'
);

select ok(
  has_function_privilege('anon', 'public.get_public_available_physical_rooms(uuid,uuid)', 'execute'),
  'anonymous visitors may read public exact-room availability'
);

select ok(
  not has_table_privilege('anon', 'public.property_rooms', 'select'),
  'public discovery does not grant anonymous access to the raw inventory table'
);

select ok(
  not has_function_privilege('authenticated', 'public.create_exact_room_hold(uuid,uuid,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.get_own_exact_room_booking_by_key(uuid,uuid,text)', 'execute'),
  'students cannot use the legacy session-parameterized hold or recovery RPCs'
);

select ok(
  has_function_privilege('authenticated', 'public.create_exact_room_hold_for_property_room(uuid,text)', 'execute')
  and has_function_privilege('authenticated', 'public.get_own_exact_room_booking_by_request_key(uuid,text)', 'execute'),
  'students can create and recover holds without choosing an academic session'
);

select set_config('request.jwt.claim.role', 'anon', true);

select is(
  (select count(*)::integer from public.get_public_open_academic_sessions(
    '10000000-0000-4000-8000-000000000001'
  )),
  2,
  'public session discovery returns open sessions for the requested institution'
);

select is(
  (select count(*)::integer from public.get_public_open_academic_sessions(
    '10000000-0000-4000-8000-000000000099'
  )),
  0,
  'public session discovery does not return sessions from another institution'
);

select is(
  (select count(*)::integer from public.get_public_available_physical_rooms(
    '60000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001'
  )),
  3,
  'anonymous exact-room discovery returns only verified available rooms'
);

select is(
  (select count(*)::integer from public.get_public_available_physical_rooms(
    '60000000-0000-4000-8000-000000000099',
    '40000000-0000-4000-8000-000000000001'
  )),
  0,
  'public exact-room discovery rejects a non-applicable session'
);

select is(
  (select count(*)::integer from public.get_public_available_physical_rooms(
    '60000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001'
  ) where room_id = '70000000-0000-4000-8000-000000000001'),
  0,
  'public exact-room discovery never exposes unverified rooms'
);

-- The publication guard permits only an administrator to change this fixture.
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000007', true);
update public.properties
set publication_status = 'draft'
where id = '40000000-0000-4000-8000-000000000001';

select is(
  (select count(*)::integer from public.get_public_available_physical_rooms(
    '60000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000001'
  )),
  0,
  'public exact-room discovery never exposes an unpublished property'
);

update public.properties
set publication_status = 'published'
where id = '40000000-0000-4000-8000-000000000001';

select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);

select is(
  (
    select count(*)::integer
    from public.property_room_features room_feature
    where room_feature.property_room_id = (
      select room_id from occupancy_test_rooms where label = 'private'
    )
      and room_feature.feature_key = 'furnished'
  ),
  1,
  'room features are recorded independently from occupancy arrangement'
);

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);

insert into occupancy_test_bookings (label, booking_id)
values (
  'private-first',
  public.create_exact_room_hold_for_property_room(
    (select room_id from occupancy_test_rooms where label = 'private'),
    'private-request-001'
  )
);

select is(
  (
    select academic_session_id
    from public.room_reservations
    where id = (select booking_id from occupancy_test_bookings where label = 'private-first')
  ),
  '60000000-0000-4000-8000-000000000001'::uuid,
  'hold creation assigns the earliest-ending open session for the property institution'
);

select is(
  public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001',
    'private-request-001'
  ),
  (select booking_id from occupancy_test_bookings where label = 'private-first'),
  'repeated request with the same idempotency key returns its original booking'
);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000001',
    'private-request-001'
  )$$,
  'P0001',
  'This idempotency key was already used for a different room or session.',
  'idempotency key cannot be reused for a different room'
);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000001',
    'other-room-request-001'
  )$$,
  'P0001',
  'You already have an active room claim for this academic session.',
  'a student cannot hold a second room for the same session'
);

select throws_ok(
  $$
    insert into public.room_reservations (
      student_user_id, university_id, property_id, room_type_id,
      academic_session_id, session_starts_on, session_ends_on, status,
      hold_expires_at, status_reason, property_room_id, occupancy_slot_id
    )
    select
      '20000000-0000-4000-8000-000000000002',
      '10000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000002',
      '60000000-0000-4000-8000-000000000001',
      current_date + 30, current_date + 90, 'held',
      now() + interval '5 minutes', 'Duplicate claim fixture',
      slot.property_room_id, slot.id
    from public.room_occupancy_slots slot
    where slot.property_room_id = (select room_id from occupancy_test_rooms where label = 'shared')
    order by slot.slot_number limit 1
  $$,
  '23505',
  null,
  'the database rejects a second active session claim even without the hold RPC'
);

select is(
  public.get_own_exact_room_booking_by_key(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001',
    'private-request-001'
  ),
  (select booking_id from occupancy_test_bookings where label = 'private-first'),
  'the owner can recover a hold after an interrupted request'
);

select is(
  (select room_id from public.get_own_exact_room_booking(
    (select booking_id from occupancy_test_bookings where label = 'private-first')
  )),
  (select room_id from occupancy_test_rooms where label = 'private'),
  'booking status identifies the selected exact room'
);

select is(
  (select count(*)::integer from public.get_own_exact_room_bookings()
   where booking_id = (select booking_id from occupancy_test_bookings where label = 'private-first')),
  1,
  'student booking history contains the owner’s exact-room hold'
);

select is(
  (select room_id from public.get_own_exact_room_bookings()
   where booking_id = (select booking_id from occupancy_test_bookings where label = 'private-first')),
  (select room_id from occupancy_test_rooms where label = 'private'),
  'student booking history identifies the selected physical room'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000003', true);

select is(
  (select count(*)::integer from public.get_own_exact_room_bookings()
   where booking_id = (select booking_id from occupancy_test_bookings where label = 'private-first')),
  0,
  'student booking history excludes another student’s booking'
);

select is(
  (select count(*)::integer from public.get_own_exact_room_booking(
    (select booking_id from occupancy_test_bookings where label = 'private-first')
  )),
  0,
  'another student cannot read the booking status'
);

select is(
  public.get_own_exact_room_booking_by_key(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001',
    'private-request-001'
  ),
  null::uuid,
  'another student cannot recover the booking using its request key'
);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001',
    'private-request-002'
  )$$,
  'P0001',
  'No verified occupancy unit remains in the selected physical room for this session.',
  'a private room rejects a second overlapping booking'
);

insert into occupancy_test_bookings (label, booking_id)
values (
  'private-next-session',
  public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000002',
    'private-request-003'
  )
);

select is(
  (
    select count(distinct booking.occupancy_slot_id)::integer
    from public.room_reservations booking
    where booking.id in (
      select booking_id
      from occupancy_test_bookings
      where label in ('private-first', 'private-next-session')
    )
  ),
  1,
  'a non-overlapping session can reuse the same private-room occupancy token'
);

select is(
  (
    select available_rooms
    from public.get_public_room_inventory_summary(
      array['40000000-0000-4000-8000-000000000001']::uuid[],
      '60000000-0000-4000-8000-000000000001'
    )
    where room_type_id = '50000000-0000-4000-8000-000000000001'
  ),
  1,
  'a current exact-room hold removes that private room from session availability'
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000004', true);

insert into occupancy_test_bookings (label, booking_id)
values (
  'shared-first',
  public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000001',
    'shared-request-001'
  )
);

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000005', true);

insert into occupancy_test_bookings (label, booking_id)
values (
  'shared-second',
  public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000001',
    'shared-request-002'
  )
);

select is(
  (
    select count(distinct booking.occupancy_slot_id)::integer
    from public.room_reservations booking
    where booking.id in (
      select booking_id
      from occupancy_test_bookings
      where label in ('shared-first', 'shared-second')
    )
  ),
  2,
  'shared-room bookings claim separate occupancy tokens'
);

select set_config('request.jwt.claim.role', 'service_role', true);
select public.start_tenant_booking_payment(
  (select booking_id from occupancy_test_bookings where label = 'shared-first'),
  'shared-test-payment-001'
);
select public.record_tenant_booking_payment_outcome(
  'shared-test-payment-001', 'succeeded', 'Database-only payment fixture'
);
select public.start_tenant_booking_payment(
  (select booking_id from occupancy_test_bookings where label = 'shared-second'),
  'shared-test-payment-002'
);
select public.record_tenant_booking_payment_outcome(
  'shared-test-payment-002', 'succeeded', 'Database-only payment fixture'
);

select lives_ok(
  $$select public.allocate_exact_room_for_paid_booking(
    (select booking_id from occupancy_test_bookings where label = 'shared-first')
  )$$,
  'the first shared-room booking allocates its exact token'
);
select lives_ok(
  $$select public.allocate_exact_room_for_paid_booking(
    (select booking_id from occupancy_test_bookings where label = 'shared-second')
  )$$,
  'a second shared-room booking can allocate its different token'
);
select is(
  (select count(distinct allocation.occupancy_slot_id)::integer
   from public.room_allocations allocation
   where allocation.booking_id in (
     select booking_id from occupancy_test_bookings
     where label in ('shared-first', 'shared-second')
   )),
  2,
  'shared-room allocations remain bound to two distinct occupancy tokens'
);

-- Room directory returns identities only for confirmed allocations in an owned room.
savepoint room_directory_fixture;
select set_config('request.headers','{"x-agency-actor":"bootstrap"}',true);
insert into public.agency_staff(email,full_name,role,password_hash,must_reset)
values('operator@example.test','Manager','manager','fixture',false),
 ('restricted@example.test','Support','support','fixture',false);
select set_config('request.headers','{"x-agency-actor":"operator@example.test"}',true);
select ok((public.room_directory(p_query=>'Occupancy Test Property')->>'total')::integer>0,
 'an active manager can search across registered rooms');
select ok(not exists(select from jsonb_array_elements(public.room_directory()->'rooms') r
 where jsonb_array_length(r->'residents')>0),'room listing contains no student profiles');
select ok((public.room_directory(p_institution=>gen_random_uuid())->>'total')::integer=0,
 'agency institution filter is applied');
select set_config('request.headers','{"x-agency-actor":"restricted@example.test"}',true);
select throws_ok($select public.room_directory()$,'P0001','Property staff required','support cannot open agency room records');
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
create temporary table room_result as select public.room_directory(
 '40000000-0000-4000-8000-000000000001',null,(select room_id from occupancy_test_rooms where label='shared'),
 '60000000-0000-4000-8000-000000000001')->'rooms'->0 as r;
select ok((select (r->>'occupied')::int=2 and jsonb_array_length(r->'residents')=2
 and (r->>'available')::int=private.room_available_slot_count((r->>'id')::uuid,(r->>'session_id')::uuid)
 from room_result),'landlord sees both confirmed students and the exact booking capacity');
select ok((select count(distinct occupant->>'student')=2 and bool_and(occupant ? 'booking' and occupant ? 'name'
 and occupant ? 'session' and occupant ? 'check_in' and not occupant ? 'phone' and not occupant ? 'email')
 from room_result cross join lateral jsonb_array_elements(r->'residents') occupant),'student fields are restricted');
select ok(jsonb_array_length(public.room_directory('40000000-0000-4000-8000-000000000001',null,
 (select room_id from occupancy_test_rooms where label='shared'),'60000000-0000-4000-8000-000000000002')->'rooms'->0->'residents')=0,
 'unrelated sessions cannot leak occupant names');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
select throws_ok($select public.room_directory('40000000-0000-4000-8000-000000000001')$,
 'P0001','A landlord property is required','students cannot open the landlord directory');
insert into public.providers(profile_id,provider_type,display_name)
 values('20000000-0000-4000-8000-000000000002','landlord','Other landlord');
select ok((public.room_directory('40000000-0000-4000-8000-000000000001',null,
 (select room_id from occupancy_test_rooms where label='shared'))->>'total')::int=0,
 'another landlord cannot open a room by guessing its UUID');
select ok(not has_function_privilege('anon','public.room_directory(uuid,uuid,uuid,uuid,text,integer)','execute'),
 'anonymous access is denied');
rollback to room_directory_fixture;

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000003', true);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000001',
    'shared-request-003'
  )$$,
  'P0001',
  'No verified occupancy unit remains in the selected physical room for this session.',
  'a shared room rejects a booking beyond its verified capacity'
);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'legacy'),
    '60000000-0000-4000-8000-000000000001',
    'legacy-request-001'
  )$$,
  'P0001',
  'No verified occupancy unit remains in the selected physical room for this session.',
  'unresolved legacy bookings conservatively block unbound room-type inventory'
);

select set_config('request.jwt.claim.role', 'service_role', true);

select public.start_tenant_booking_payment(
  (select booking_id from occupancy_test_bookings where label = 'private-first'),
  'occupancy-test-payment-001'
);

select public.record_tenant_booking_payment_outcome(
  'occupancy-test-payment-001',
  'succeeded',
  'Database test fixture; no provider call was made.'
);

select is(
  (
    select status
    from public.room_reservations
    where id = (select booking_id from occupancy_test_bookings where label = 'private-first')
  ),
  'paid_awaiting_allocation',
  'verified payment outcome reaches the paid allocation state'
);

select is(
  private.room_available_slot_count(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001'
  ), 0, 'a paid room remains unavailable while allocation is pending'
);

create temporary table occupancy_test_allocations (
  allocation_id uuid not null
) on commit drop;

insert into occupancy_test_allocations (allocation_id)
values (
  public.allocate_exact_room_for_paid_booking(
    (select booking_id from occupancy_test_bookings where label = 'private-first')
  )
);

select is(
  public.allocate_exact_room_for_paid_booking(
    (select booking_id from occupancy_test_bookings where label = 'private-first')
  ),
  (select allocation_id from occupancy_test_allocations limit 1),
  'repeated exact-room allocation returns the existing allocation'
);

select is(
  private.room_available_slot_count(
    (select room_id from occupancy_test_rooms where label = 'private'),
    '60000000-0000-4000-8000-000000000001'
  ), 0, 'an allocated paid room remains unavailable for the same session'
);

select throws_ok(
  $$select public.rename_property_room(r.id, r.room_code, 'renamed') from public.property_rooms r where r.id=(select room_id from occupancy_test_rooms where label='private')$$,
  'P0001', 'A room with booking history cannot be renamed.',
  'a room with booking history cannot be renamed'
);

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select is(
  (select allocation_id from public.get_own_exact_room_bookings()
   where booking_id = (select booking_id from occupancy_test_bookings where label = 'private-first')),
  (select allocation_id from occupancy_test_allocations limit 1),
  'student booking history only confirms the exact matching allocation'
);
select set_config('request.jwt.claim.role', 'service_role', true);

select is(
  (
    select count(*)::integer
    from public.room_allocations allocation
    where allocation.booking_id = (
      select booking_id
      from occupancy_test_bookings
      where label = 'private-first'
    )
      and allocation.occupancy_slot_id = (
        select booking.occupancy_slot_id
        from public.room_reservations booking
        where booking.id = (
          select booking_id
          from occupancy_test_bookings
          where label = 'private-first'
        )
      )
      and allocation.allocation_source = 'automatic'
  ),
  1,
  'allocation retains the exact room and occupancy unit selected by the booking'
);

select throws_ok(
  $$
    insert into public.room_reservations (
      student_user_id, university_id, property_id, room_type_id,
      academic_session_id, session_starts_on, session_ends_on, status,
      hold_expires_at, status_reason, property_room_id, occupancy_slot_id
    )
    select
      '20000000-0000-4000-8000-000000000003',
      booking.university_id,
      booking.property_id,
      booking.room_type_id,
      booking.academic_session_id,
      booking.session_starts_on,
      booking.session_ends_on,
      'held',
      now() + interval '5 minutes',
      'Expected exclusion-constraint failure',
      booking.property_room_id,
      booking.occupancy_slot_id
    from public.room_reservations booking
    where booking.id = (
      select booking_id
      from occupancy_test_bookings
      where label = 'private-first'
    )
  $$,
  '23P01',
  null,
  'the exclusion constraint rejects an overlapping claim for the same token'
);

select throws_ok(
  $$select public.set_property_room_status(
    (select room_id from occupancy_test_rooms where label = 'private'),
    'maintenance'
  )$$,
  'P0001',
  'A room with an active or unresolved legacy booking cannot be taken out of service.',
  'inventory status cannot invalidate an active room claim'
);

select throws_ok(
  $$select public.update_verified_property_room(
    (select room_id from occupancy_test_rooms where label = 'private'),
    'shared',
    2,
    array[]::text[]
  )$$,
  'P0001',
  'Room occupancy cannot change while an active booking claims one of its slots.',
  'capacity cannot change while an active booking claims a token'
);

insert into public.room_reservations (
  student_user_id, university_id, property_id, room_type_id,
  academic_session_id, session_starts_on, session_ends_on, status,
  hold_expires_at, status_reason, property_room_id, occupancy_slot_id
)
select
  '20000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000001',
  current_date + 30, current_date + 90, 'held',
  now() - interval '1 minute', 'Expired hold fixture', slot.property_room_id, slot.id
from public.room_occupancy_slots slot
where slot.property_room_id = (select room_id from occupancy_test_rooms where label = 'expired');

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000006', true);

select is(
  (select status from public.get_own_exact_room_booking(
    (select id from public.room_reservations where status_reason = 'Expired hold fixture')
  )),
  'expired',
  'status reports an uninitiated elapsed hold as expired'
);

insert into occupancy_test_bookings (label, booking_id)
values (
  'after-expiry',
  public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'expired'),
    '60000000-0000-4000-8000-000000000001',
    'after-expiry-request-001'
  )
);

select is(
  (select status from public.room_reservations where status_reason = 'Initial five-minute hold expired before payment initiation' and student_user_id = '20000000-0000-4000-8000-000000000006'),
  'expired',
  'creating a new hold releases the old uninitiated elapsed hold'
);

select is(
  (select status from public.room_reservations where id = (select booking_id from occupancy_test_bookings where label = 'after-expiry')),
  'held',
  'the expired token can be safely reclaimed'
);

select set_config('request.jwt.claim.role', 'service_role', true);
insert into public.room_reservations (
  student_user_id, university_id, property_id, room_type_id,
  academic_session_id, session_starts_on, session_ends_on, status,
  hold_expires_at, payment_started_at, status_reason, property_room_id, occupancy_slot_id
)
select
  '20000000-0000-4000-8000-000000000006',
  '10000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '60000000-0000-4000-8000-000000000002',
  current_date + 90, current_date + 150, 'payment_pending',
  now() - interval '1 minute', now() - interval '2 minutes',
  'Pending payment fixture', slot.property_room_id, slot.id
from public.room_occupancy_slots slot
where slot.property_room_id = (select room_id from occupancy_test_rooms where label = 'expired');

select set_config('request.jwt.claim.role', 'authenticated', true);
select is(
  (select status from public.get_own_exact_room_booking(
    (select id from public.room_reservations where status_reason = 'Pending payment fixture')
  )),
  'payment_pending',
  'an elapsed timer does not expire an initiated payment'
);

select throws_ok(
  $$select public.create_exact_room_hold(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    '60000000-0000-4000-8000-000000000002',
    'pending-payment-request-001'
  )$$,
  'P0001',
  'You already have an active room claim for this academic session.',
  'an unresolved payment blocks another claim in its session'
);

update public.academic_sessions
set status = 'closed'
where university_id = '10000000-0000-4000-8000-000000000001';

select throws_ok(
  $$select public.create_exact_room_hold_for_property_room(
    (select room_id from occupancy_test_rooms where label = 'shared'),
    'no-session-request-001'
  )$$,
  'P0001',
  'No open academic session is currently available for this property institution.',
  'hold creation is blocked when the property institution has no open session'
);

set constraints all immediate;
select * from finish();
rollback;
