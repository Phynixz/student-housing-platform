begin;

select plan(10);

insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000096', 'Payment Quote University', 'payment-quote-university', 'Malete', 'Kwara');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('20000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'quote-provider@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'quote-student@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000098', 'authenticated', 'authenticated', 'quote-other@example.test', '', now());
update public.profiles set university_id = '10000000-0000-4000-8000-000000000096'
where id in ('20000000-0000-4000-8000-000000000097', '20000000-0000-4000-8000-000000000098');
insert into public.providers (id, profile_id, provider_type, verification_status, display_name)
values ('30000000-0000-4000-8000-000000000096', '20000000-0000-4000-8000-000000000096', 'landlord', 'verified', 'Quote Provider');
insert into public.properties (id, provider_id, university_id, name, slug, area, verification_status, publication_status)
values ('40000000-0000-4000-8000-000000000096', '30000000-0000-4000-8000-000000000096',
  '10000000-0000-4000-8000-000000000096', 'Quote Property', 'quote-property', 'Malete', 'verified', 'published');
insert into public.room_types (id, property_id, name, annual_rent, capacity)
values ('50000000-0000-4000-8000-000000000096', '40000000-0000-4000-8000-000000000096', 'Quote Room', 100000.50, 1);
insert into public.property_fees (room_type_id, label, amount, required)
values
  ('50000000-0000-4000-8000-000000000096', 'Service', 2500.25, true),
  ('50000000-0000-4000-8000-000000000096', 'Parking', 3000, false);
insert into public.academic_sessions (id, university_id, name, starts_on, ends_on, status)
values ('60000000-0000-4000-8000-000000000096', '10000000-0000-4000-8000-000000000096',
  'Quote Session', current_date + 1, current_date + 100, 'open');

select set_config('request.jwt.claim.role', 'service_role', true);
create temporary table quote_fixture (room_id uuid, booking_id uuid);
insert into quote_fixture (room_id)
select public.register_verified_property_room('50000000-0000-4000-8000-000000000096',
  'Q-01', 'available', 'private', 1, array[]::text[]);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000097', true);
update quote_fixture set booking_id = public.create_exact_room_hold(room_id,
  '60000000-0000-4000-8000-000000000096', 'quote-test-key-001');

select is((select (public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo from quote_fixture),
  10950079::bigint, 'rent and required fees are calculated in whole kobo');
select is((select jsonb_array_length(fee_snapshot) from public.exact_room_payment_obligations),
  3, 'the snapshot includes rent, service fee and required fees, not optional fees');
update public.room_types set annual_rent = 200000
where id = '50000000-0000-4000-8000-000000000096';
select is((select (public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo from quote_fixture),
  10950079::bigint, 'a repeated request preserves the original amount');
select throws_ok($$update public.exact_room_payment_obligations set amount_kobo = 1$$,
  'P0001', 'A payment obligation cannot be changed or deleted.', 'the amount cannot be updated');
select throws_ok($$delete from public.exact_room_payment_obligations$$,
  'P0001', 'A payment obligation cannot be changed or deleted.', 'the obligation cannot be deleted');

select set_config('request.jwt.claim.role', 'service_role', true);
create temporary table payment_attempt_fixture (attempt_id uuid);
insert into payment_attempt_fixture
select public.start_tenant_booking_payment(
  (select booking_id from quote_fixture),
  'dccr_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
);
insert into public.exact_room_checkouts (
  booking_id, obligation_id, attempt_id, reference, mode
)
select quote_fixture.booking_id, obligation.id, attempt_id,
  'dccr_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'test'
from quote_fixture
cross join payment_attempt_fixture
join public.exact_room_payment_obligations obligation
  on obligation.booking_id = quote_fixture.booking_id;
select is(public.record_exact_room_checkout_verification(
  'dccr_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'failed', 12345
), (select booking_id from quote_fixture),
  'a server-verified terminal failure records its exact booking');
select is((select status from public.room_reservations
  where id = (select booking_id from quote_fixture)), 'payment_failed',
  'a verified failure releases the booking hold');

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000098', true);
select throws_ok($$select public.prepare_exact_room_payment_obligation((select booking_id from quote_fixture))$$,
  'P0001', 'Your exact-room booking could not be found.', 'another student cannot create or view the quote');
grant select on quote_fixture to authenticated;
set local role authenticated;
select is((select count(*)::integer from public.exact_room_payment_obligations),
  0, 'another student cannot read the obligation through RLS');
select throws_ok(
  $$insert into public.exact_room_payment_obligations(booking_id, amount_kobo, currency, fee_snapshot)
    select booking_id, 1, 'NGN', '[]'::jsonb from quote_fixture$$,
  '42501', null, 'students cannot insert their own amounts'
);

select * from finish();
rollback;
