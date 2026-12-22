begin;

select plan(5);

insert into public.universities (id, name, slug, city, state)
values (
  '10000000-0000-4000-8000-000000000077',
  'Physical Room Count Test University',
  'physical-room-count-test-university',
  'Malete',
  'Kwara'
);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values (
  '20000000-0000-4000-8000-000000000077',
  'authenticated',
  'authenticated',
  'physical-room-count-provider@example.test',
  '',
  now()
);

update public.profiles set phone='+2348012345678',listing_phone_validated=true
where id='20000000-0000-4000-8000-000000000077';
insert into public.providers (
  id,
  profile_id,
  provider_type,
  verification_status,
  display_name
)
values (
  '30000000-0000-4000-8000-000000000077',
  '20000000-0000-4000-8000-000000000077',
  'landlord',
  'verified',
  'Physical Room Count Test Provider'
);

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config(
  'request.jwt.claim.sub',
  '20000000-0000-4000-8000-000000000077',
  true
);

create temporary table landlord_physical_room_count_test (
  property_id uuid not null
) on commit drop;

insert into landlord_physical_room_count_test (property_id)
values (
  public.create_property_application_draft(
    '10000000-0000-4000-8000-000000000077',
    'Physical Room Count Test Property',
    'physical-room-count-test-property',
    'Draft property for the physical-room count test.',
    'Malete',
    null,
    'Self-contained',
    250000,
    '[]'::jsonb,
    '{}'::uuid[],
    8
  )
);

select is(
  (
    select submission.reported_physical_room_count
    from public.property_detail_submissions submission
    join landlord_physical_room_count_test property
      on property.property_id = submission.property_id
  ),
  8,
  'the draft retains the landlord-reported physical-room count'
);

select is(
  (
    select count(*)::integer
    from public.property_rooms room
    join landlord_physical_room_count_test property
      on property.property_id = room.property_id
  ),
  0,
  'registering a reported count does not create physical-room inventory'
);

update public.property_detail_submissions
set reported_physical_room_count = null
where property_id = (
  select property_id from landlord_physical_room_count_test
);

select throws_ok(
  $$update public.property_detail_submissions
    set status = 'pending_review'
    where property_id = (
      select property_id from landlord_physical_room_count_test
    )$$,
  'P0001',
  'A positive landlord-reported physical-room count is required before review.',
  'a submission without a reported physical-room count cannot enter review'
);

update public.property_detail_submissions
set reported_physical_room_count = 8
where property_id = (
  select property_id from landlord_physical_room_count_test
);

select lives_ok(
  $$update public.property_detail_submissions
    set status = 'pending_review'
    where property_id = (
      select property_id from landlord_physical_room_count_test
    )$$,
  'a submission with a positive reported physical-room count can enter review'
);

select ok(
  not has_table_privilege('authenticated', 'public.room_allocations', 'insert')
  and not has_table_privilege('authenticated', 'public.room_occupancy_slots', 'update')
  and not has_table_privilege('authenticated', 'public.exact_room_payment_obligations', 'update'),
  'a landlord reporting rooms cannot allocate slots or change booking obligations'
);

select * from finish();
rollback;
