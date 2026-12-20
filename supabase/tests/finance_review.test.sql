begin;

select plan(13);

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

insert into public.agency_payment_terms(id,provider_id,commission_bps,commission_base,service_fee_kobo,bearer)
values('90000000-0000-4000-8000-000000000096','30000000-0000-4000-8000-000000000096',1000,'rent',700,'account');
select ok(not has_table_privilege('service_role','private.approved_split_terms','insert'),'draft cannot be activated by the application');
select ok(not has_table_privilege('authenticated','public.agency_payment_terms','select'),'internal commercial settings stay private');
select ok(not has_table_privilege('authenticated','public.provider_ledger','select'),'private ledger');
savepoint draft;
select ok((public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo=10250075,'unapproved draft leaves quote unchanged') from quote_fixture;
rollback to draft;
insert into private.approved_split_terms(provider_id,terms_id,mode,subaccount)
values('30000000-0000-4000-8000-000000000096','90000000-0000-4000-8000-000000000096','test','ACCT_Test');
insert into public.provider_payment_accounts(provider_id,status,subaccount_code)
values('30000000-0000-4000-8000-000000000096','active','ACCT_Test');
select ok((public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo=10250775,'only student fee increases total') from quote_fixture;
select ok(commission_kobo=1000005 and provider_share_kobo=9250070 and service_fee_kobo=700,'quote balances in whole kobo') from public.exact_room_payment_obligations where booking_id=(select booking_id from quote_fixture);
select set_config('request.jwt.claim.role','service_role',true);
select throws_ok($$select public.begin_room_checkout_with_terms(booking_id,'20000000-0000-4000-8000-000000000097',id,'dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','live') from public.exact_room_payment_obligations where booking_id=(select booking_id from quote_fixture)$$,'P0001','Split destination requires review','reject mode mismatch atomically');
select ok(public.begin_room_checkout_with_terms(booking_id,'20000000-0000-4000-8000-000000000097',id,'dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','test')->'split'=
'{"bearer":"account","subaccount":"ACCT_Test","transaction_charge":1000705}'::jsonb,'only approved split leaves server')
from public.exact_room_payment_obligations where booking_id=(select booking_id from quote_fixture);
select public.record_payment_exception('test','dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',null,'charge.dispute.create','123');
select public.record_payment_exception('test','dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',null,'charge.dispute.create','123');
select ok(count(*)=1,'replayed events open one review') from public.financial_cases where booking_id=(select booking_id from quote_fixture);
select throws_ok($$insert into public.financial_cases(booking_id,student_id,kind,reason)
select booking_id,'20000000-0000-4000-8000-000000000098','refund','Wrong student' from quote_fixture$$,'P0001','Booking does not match student','booking owner only');
insert into public.financial_cases(booking_id,student_id,kind,reason)
select booking_id,'20000000-0000-4000-8000-000000000097','cancellation','Please review' from quote_fixture;
update public.financial_cases set status='closed',feedback='Contact the agency' where kind='cancellation' and booking_id=(select booking_id from quote_fixture);
select ok(status='payment_pending','no cancellation or release on case closure') from public.room_reservations where id=(select booking_id from quote_fixture);
select set_config('request.headers','{"x-agency-actor":"bootstrap"}',true);
insert into public.agency_staff(email,full_name,role,password_hash,must_reset) values('owner@example.test','Owner','owner','test',false);
select set_config('request.headers','{"x-agency-actor":"owner@example.test"}',true);
select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','settlement',2000,'statement-1',current_date);
select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','reserve_credit',1000,'statement-2',current_date);
select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','reserve_debit',500,'statement-3',current_date);
select ok(balance_kobo=500,'settlements excluded from reserve balance') from public.provider_reserves where property_id='40000000-0000-4000-8000-000000000096';
select throws_ok($$select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','reserve_debit',501,'statement-4',current_date)$$,'P0001','Insufficient recorded reserve','cannot overdraw the reserve');
select * from finish();
rollback;
