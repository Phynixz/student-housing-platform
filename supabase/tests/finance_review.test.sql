begin;

select plan(130);

insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000096', 'Payment Quote University', 'payment-quote-university', 'Malete', 'Kwara');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('20000000-0000-4000-8000-000000000096', 'authenticated', 'authenticated', 'quote-provider@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000097', 'authenticated', 'authenticated', 'quote-student@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000098', 'authenticated', 'authenticated', 'quote-other@example.test', '', now());
update public.profiles set university_id = '10000000-0000-4000-8000-000000000096'
where id in ('20000000-0000-4000-8000-000000000097', '20000000-0000-4000-8000-000000000098');
update public.profiles set phone='+2348012345678',listing_phone_validated=true
where id='20000000-0000-4000-8000-000000000096';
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

select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.headers','{"x-agency-actor":"bootstrap"}',true);
insert into public.agency_staff(email,full_name,role,password_hash,must_reset) values('owner@example.test','Owner','owner','test',false),('second@example.test','Second','owner','test',false);
select set_config('request.headers','{"x-agency-actor":"owner@example.test","x-agency-reason":"VGVzdCBjaGFuZ2U="}',true);
insert into public.agency_payment_terms(id,provider_id,commission_bps,commission_base,service_fee_kobo,bearer)
values('90000000-0000-4000-8000-000000000096','30000000-0000-4000-8000-000000000096',1000,'rent',700,'account');
insert into public.agency_payment_terms(provider_id,commission_bps,commission_base,service_fee_kobo,bearer,band_min_kobo,band_max_kobo)
values ('30000000-0000-4000-8000-000000000096',500,'rent',250,'account',0,100000);
insert into public.agency_payment_terms(provider_id,commission_bps,commission_base,service_fee_kobo,bearer,band_min_kobo,band_max_kobo)
values ('30000000-0000-4000-8000-000000000096',600,'rent',350,'account',0,100000);
select ok(exists(select from public.audit_events where action='band_revised' and previous_value->>'commission_bps'='500'
 and new_value->>'commission_bps'='600' and new_value->>'service_fee_kobo'='350' and actor_role='owner' and reason='Test change'),'commission and fee revision records actor and earlier values');
select throws_ok($$insert into private.approved_split_terms(provider_id,terms_id,mode,subaccount)
select provider_id,id,'test','ACCT_Test' from public.agency_payment_terms where band_min_kobo=0 limit 1$$,
'P0001','Commission bands are draft only','bands cannot enter checkout');
select ok(not exists(select from public.audit_events where entity='agency_staff' and
 (new_value ? 'password_hash' or new_value ? 'session_version')),'sensitive staff credentials excluded');
select ok(not has_table_privilege('service_role','private.approved_split_terms','insert'),'draft cannot be activated by the application');
select ok(not has_table_privilege('authenticated','public.agency_payment_terms','select'),'internal commercial settings stay private');
select ok(not has_table_privilege('authenticated','public.provider_ledger','select'),'private ledger');
select set_config('request.jwt.claim.role','authenticated',true);
savepoint draft;
select ok((public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo=10950079,'unapproved draft leaves quote unchanged') from quote_fixture;
rollback to draft;
-- Local SQL fixture only. Simulate independent receipts without a connection to Paystack.
insert into private.approved_split_terms(provider_id,terms_id,mode,subaccount)
values('30000000-0000-4000-8000-000000000096','90000000-0000-4000-8000-000000000096','live','ACCT_Test');
select set_config('request.jwt.claim.role','service_role',true);
insert into public.provider_payment_accounts(provider_id,status,subaccount_code,checkout_mode)
values('30000000-0000-4000-8000-000000000096','active','ACCT_Test','test');
select set_config('request.jwt.claim.role','authenticated',true);
select ok((public.prepare_exact_room_payment_obligation(booking_id)).amount_kobo=10950079,'only student fee increases total') from quote_fixture;
select ok(commission_kobo=0 and provider_share_kobo=10250075 and service_fee_kobo=700004,'quote balances in whole kobo') from public.exact_room_payment_obligations where booking_id=(select booking_id from quote_fixture);
select set_config('request.jwt.claim.role','service_role',true);
select throws_ok($$select public.begin_room_checkout_with_terms(booking_id,'20000000-0000-4000-8000-000000000097',id,'dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','live') from public.exact_room_payment_obligations where booking_id=(select booking_id from quote_fixture)$$,'P0001','Live checkout disabled','reject mode mismatch atomically');
select ok(public.rent_fee_preview(9999999)=500000 and public.rent_fee_preview(10000000)=700000 and public.rent_fee_preview(30000000)=2400000 and public.rent_fee_preview(50000000)=5000000 and public.rent_fee_preview(80000000)=9600000 and public.rent_fee_preview(100000000)=15000000,'all rent thresholds in whole kobo');
select ok((public.public_service_fees(array[room_type_id])->>room_type_id::text)::bigint=700004,'listing and checkout agree') from public.room_reservations where id=(select booking_id from quote_fixture);
savepoint visibility;
select ok(not exists(select from public.own_room_inventory('30000000-0000-4000-8000-000000000096')),'student cannot read landlord inventory');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000096',true);
select ok(exists(select from public.own_room_inventory('30000000-0000-4000-8000-000000000096') where total_count=1 and occupied_count=0 and available_count=0),'unpaid hold is protected but is not occupancy');
rollback to visibility;
savepoint agency_intake;
select public.register_agency_property('30000000-0000-4000-8000-000000000096','10000000-0000-4000-8000-000000000096','Agency intake','Malete','New draft');
select ok(exists(select from public.properties p join public.property_detail_submissions d on d.property_id=p.id where p.name='Agency intake' and d.status='draft' and p.publication_status='draft' and not exists(select from public.property_rooms r where r.property_id=p.id)),'agency registration creates landlord draft without inventory or publication');
select throws_ok($$select public.register_agency_property('30000000-0000-4000-8000-000000000096','10000000-0000-4000-8000-000000000096','Agency intake','Malete','Duplicate')$$,'P0001','Property already registered','duplicate draft protected');
select public.update_institution(id,'New name',city,state,jsonb_build_object('name',name,'city',city,'state',state)) from public.universities where id='10000000-0000-4000-8000-000000000096';
select ok(exists(select from public.universities where name='New name'),'agency edits institution without changing identity');
create temporary table intake_fixture as select d.id,d.property_id from public.property_detail_submissions d join public.properties p on p.id=d.property_id where p.name='Agency intake';
update public.property_detail_submissions set status='pending_review',submitted_at=now(),reported_physical_room_count=1,proposed_room_type_name='Studio',proposed_annual_rent=100000 where id=(select id from intake_fixture);
select ok(exists(select from public.agency_notifications where topic='property_detail_submissions' and record_id=(select id::text from intake_fixture)),'submitted details link to the review queue');
select public.review_property_details(id,'changes_requested','Confirm the room code','owner@example.test') from intake_fixture;
select ok(exists(select from public.account_notifications where topic='details' and record_id=(select id from intake_fixture) and message like '%corrections%'),'correction request reaches landlord');
update public.property_detail_submissions set status='pending_review',submitted_at=now() where id=(select id from intake_fixture);
select public.review_property_details(id,'approved','Details verified','owner@example.test') from intake_fixture;
select ok(exists(select from public.properties where name='Agency intake' and publication_status='draft'),'approving details cannot publish');
select ok(not exists(select from public.get_public_room_inventory_summary(array[(select property_id from intake_fixture)],null)),'unpublished rooms remain private');
insert into public.property_images(property_id,storage_path) select property_id,'fixtures/listing.jpg' from intake_fixture;
select public.set_admin_room_proposal(id,null,'["East-01"]'::jsonb,'owner@example.test') from intake_fixture;
select public.publish_property_with_rooms(id,'Approved listing',2) from intake_fixture;
select ok(exists(select from public.get_public_room_inventory_summary(array[(select property_id from intake_fixture)],null) where available_rooms=1 and verified_capacity=2),'separate publication makes the exact room discoverable');
select ok(exists(select from public.account_notifications where topic='listing' and property_id=(select property_id from intake_fixture) and message like '%published%'),'landlord sees publication result');
set constraints pending_listing_notice immediate;
select ok(not exists(select from public.agency_notifications where topic='properties' and property_id=(select property_id from intake_fixture)),'atomic publication leaves no stale listing review alert');
rollback to agency_intake;
savepoint configs;
select ok(array_agg(rate_bps order by min_kobo)=array[500,700,800,1000,1200,1500],'initial schedule') from public.current_commission_bands;
select throws_ok($$select public.configure_finances('band',null,1000,current_date+1,0,20000000,true)$$,'P0001','Commission ranges overlap','overlap rejected');
select public.configure_finances('band',revision,800,current_date+1,min_kobo,max_kobo,false)
 from public.current_commission_bands where min_kobo=10000000;
select public.configure_finances('band',null,650,current_date+1,10000000,30000000,true);
select ok(rate_bps=650,'replacement starts on effective day') from private.bands_on(current_date+1) where min_kobo=10000000 and enabled;
select ok(commission_bps=700 and service_fee_kobo=700004,'rate edits preserve snapshot') from public.exact_room_payment_obligations;
select public.configure_finances('reserve',1,250,null,null,null,true,'Maintenance savings preview');
select ok(not exists(select from public.provider_ledger),'reserve terms create no charges');
rollback to configs;
select ok(public.begin_room_checkout_with_terms(booking_id,'20000000-0000-4000-8000-000000000097',id,'dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','test')->'split'=
'{"bearer":"account","subaccount":"ACCT_Test","transaction_charge":700004}'::jsonb,'only approved split leaves server')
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
select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','settlement',2000,'statement-1',current_date);
select throws_ok($$select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','reserve_credit',1000,'statement-2',current_date)$$,'P0001','Reserve entries disabled','new reserve credits disabled');
select ok(not exists(select from public.provider_reserves where balance_kobo<>0),'no reserve balance');
select throws_ok($$select public.record_provider_entry('30000000-0000-4000-8000-000000000096','40000000-0000-4000-8000-000000000096','reserve_debit',501,'statement-4',current_date)$$,'P0001','Insufficient recorded reserve','no reserve withdrawal');
select ok(not has_function_privilege('authenticated','public.cancel_tenant_booking(uuid)','execute'),'landlords cannot cancel through the legacy RPC');
select ok(not has_table_privilege('authenticated','public.room_allocations','update') and not has_table_privilege('authenticated','public.room_reservations','update'),'landlords cannot move rooms or change bookings');
select ok(not has_table_privilege('authenticated','public.financial_transactions','select') and not has_table_privilege('service_role','public.financial_transactions','update'),'ledger protected');
select ok(not has_table_privilege('authenticated','public.audit_events','select') and not has_table_privilege('service_role','public.audit_events','delete'),'audit access restricted');
select throws_ok($$insert into public.financial_cases(booking_id,student_id,kind,reason)
select booking_id,'20000000-0000-4000-8000-000000000097','refund','Please refund' from quote_fixture$$,'P0001','Refund workflow disabled','refunds disabled at DB boundary');
select ok(count(*)=1,'dispute linked once') from public.financial_transactions where kind='chargeback' and related_id is not null;
select ok(sum(expected_kobo)=10950079,'split expectations balance') from public.financial_transactions where kind in ('landlord_split','agency_split');
update public.exact_room_checkouts set initialization_status='ready',authorization_url='https://example.test/checkout',split_instructed=true where reference='dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
select ok(count(*)=1,'split instruction recorded once') from public.financial_transactions where kind='split_instructed';
select public.record_paid_checkout('dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','success',12345,100,'card',now()-interval '1 hour');
select public.record_checkout_evidence('dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','success',12345,100,'card');
select ok(count(*)=1 and max(actual_kobo)=100,'verified fee recorded once') from public.financial_transactions where kind='processing_charge';
select ok(count(*)=1 and max(actual_kobo)=10950079,'verified receipt linked once') from public.financial_transactions where kind='payment_verified' and related_id is not null;
select ok(not exists(select from public.financial_transactions where kind='settlement' and reference is not null),'verification never implies settlement');
select public.reconcile_transaction(id,'settlement',699804,'proof-agency') from public.financial_transactions where kind='agency_split';
select ok(expected_kobo=699904 and difference_kobo=-100 and status='difference','agency variance uses amount after processing fee') from public.transaction_register where evidence='proof-agency';
select ok(current_status='expected','agency receipt does not confirm landlord settlement') from public.transaction_register where kind='landlord_split';
select public.reconcile_transaction(id,'settlement',10250075,'proof-landlord') from public.financial_transactions where kind='landlord_split';
select ok(exists(select from public.transaction_register where evidence='proof-landlord' and status='confirmed' and difference_kobo=0) and not exists(select from public.provider_ledger where evidence_reference='proof-landlord'),'test receipts reconcile without creating real landlord payouts');
select throws_ok($$select public.reconcile_transaction(id,'settlement',10250075,'other-proof') from public.financial_transactions where kind='landlord_split'$$,'23505',null,'same recipient split cannot be settled twice');
select public.report_allocation_exception(booking_id) from quote_fixture;
select public.report_allocation_exception(booking_id) from quote_fixture;
select ok((select count(*)=1 from public.agency_notifications where topic='allocation'),'only one allocation alert per booking');
select ok(exists(select from public.agency_notifications where topic='ledger' and queue='payments'),'settlement discrepancy opens a notice');
select ok((select count(*)=1 from public.account_notifications where topic='statement' and recipient='20000000-0000-4000-8000-000000000096'),'landlord sees simulated settlement');
select ok((select count(*)=1 from public.account_notifications where topic='booking' and message like '%Payment verified%'),'one payment confirmation despite replay');
savepoint cancellation;
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-30 10:00+01','2027-01-08','change_of_mind'))=10000,'inclusive 48 hours and seven days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-20 10:00+01','2027-02-01','change_of_mind'))=9000,'31 days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-20 10:00+01','2027-01-31','change_of_mind'))=7500,'30 days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-20 10:00+01','2027-01-16','change_of_mind'))=7500,'15 days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-20 10:00+01','2027-01-15','change_of_mind'))=5000,'14 days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-30 09:59+01','2027-01-08','change_of_mind'))=5000,'over 48 hours at seven days');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-31 10:00+01','2027-01-07','change_of_mind')) is null,'six days manual review');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-31 10:00+01','2026-12-31','change_of_mind'))=0,'after check-in change of mind');
select ok((select bps from private.refund_rule('2027-01-01 10:00+01','2026-12-31 10:00+01','2026-12-31','defect')) is null,'defect requires review');
select public.allocate_exact_room_for_paid_booking(booking_id) from quote_fixture;
select set_config('request.headers','{"x-agency-actor":"20000000-0000-4000-8000-000000000096"}',true);
select throws_ok($$select public.request_cancellation(booking_id,'unavailable','No room available') from quote_fixture$$,'P0001','Student or agency required','landlord cannot initiate cancellation');
select set_config('request.headers','{"x-agency-actor":"20000000-0000-4000-8000-000000000097"}',true);
insert into public.portal_requests(property_id,requester,kind,details,intervention_booking_id)
select '40000000-0000-4000-8000-000000000096','20000000-0000-4000-8000-000000000096','correction','Request agency help',booking_id from quote_fixture;
select ok(exists(select from public.stay_directory where confirmed and id=(select booking_id from quote_fixture)),'intervention request does not mutate booking');
select throws_ok($$insert into public.portal_requests(property_id,requester,kind,details,intervention_booking_id)
select '40000000-0000-4000-8000-000000000096','20000000-0000-4000-8000-000000000098','correction','Request agency help',booking_id from quote_fixture$$,'P0001',null,'another user cannot report a stay as its landlord');
select public.request_cancellation(booking_id,'unavailable','No room available') from quote_fixture;
select throws_ok($$select public.request_cancellation(booking_id,'unavailable','Duplicate case') from quote_fixture$$,'23505',null,'no duplicate open case');
select set_config('request.headers','{"x-agency-actor":"owner@example.test","x-agency-reason":"VGVzdCBjaGFuZ2U="}',true);
select ok(exists(select from public.account_notifications where topic='occupant' and recipient='20000000-0000-4000-8000-000000000096' and record_id=(select booking_id from quote_fixture)),'confirmed booking reaches landlord');
select ok(exists(select from public.account_notifications where topic='booking' and message like '%Booking confirmed%'),'confirmed booking reaches student');
select ok(exists(select from public.agency_notifications where topic='cancellation'),'refund queue deep link');
select ok(exists(select from public.cancellation_register where provisional and suggested_kobo is null and suggested_bps is null and status='open'),'no estimate from session start');
select throws_ok($$select public.decide_cancellation(id,'approved','landlord_failure',session_starts_on,null,'Confirmed by phone','Your booking cannot be provided','open') from public.cancellation_register where status='open'$$,'P0001','Confirm the booking check-in date first','missing confirmed date prevents a decision');
select public.confirm_booking_date(booking_id,current_date+41,null) from quote_fixture;
select ok(exists(select from public.cancellation_register where not provisional and confirmed_check_in=current_date+41 and suggested_bps=10000),'estimate uses verified date');
select throws_ok($$select public.confirm_booking_date(booking_id,current_date+43,null) from quote_fixture$$,'P0001','Refresh booking date','stale confirmation refused');
select throws_ok($$select public.decide_cancellation(id,'approved','agency_failure',current_date+40,null,'Confirmed by phone','Cannot fulfill booking','open') from public.cancellation_register where status='open'$$,'P0001','Confirm the booking check-in date first','forged date rejected');
select ok(exists(select from public.own_booking_dates() where check_in=current_date+41),'student can read verified check-in');
savepoint visibility;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000096',true);
select ok(not exists(select from public.own_booking_dates()),'landlord cannot read student dates');
select ok(exists(select from public.own_room_inventory('30000000-0000-4000-8000-000000000096') where occupied_count=1 and available_count=0),'allocation appears in landlord counts');
rollback to visibility;
savepoint alternative_decisions;
select public.confirm_booking_date(booking_id,current_date-1,revision) from public.confirmed_booking_dates;
select throws_ok($$select public.decide_cancellation(id,'approved','change_of_mind',current_date+40,1200,'Confirmed by phone','Review complete','open') from public.cancellation_register where status='open'$$,'P0001','Policy amount cannot be overridden','fixed policy cannot be overridden');
select throws_ok($$select public.decide_cancellation(id,'approved','defect',current_date-1,null,'Inspection record','Review complete','open') from public.cancellation_register where status='open'$$,'P0001','Document a manual amount','post-check-in defect requires documented review');
select public.decide_cancellation(id,'approved','defect',current_date-1,55005,'Inspection record','Review complete','open') from public.cancellation_register where status='open';
select ok(exists(select from public.cancellation_register where rule='documented_review' and refund_kobo=55005 and agency_kobo+landlord_kobo=55005),'partial refund balances to the last kobo');
rollback to alternative_decisions;
select public.decide_cancellation(id,'rejected','change_of_mind',confirmed_check_in,null,'Student withdrew request','Your room remains reserved','open') from public.cancellation_register where status='open';
select ok(exists(select from public.cancellation_register where refund_status='rejected' and booking_status='allocated' and refund_kobo=0),'rejection leaves the allocation intact');
rollback to alternative_decisions;
select public.decide_cancellation(id,'approved','landlord_failure',confirmed_check_in,null,'Confirmed by phone','Your booking cannot be provided','open') from public.cancellation_register where status='open';
select ok(exists(select from public.cancellation_register where refund_kobo=10950079 and landlord_kobo=10250075 and agency_kobo=700004 and refund_status='approved_not_sent' and booking_status='cancelled'),'agency approval releases room with full linked liability');
select ok(exists(select from public.financial_transactions where kind='refund_approved' and actual_kobo is null and related_id is not null),'refund approval does not send money');
select ok(exists(select from public.account_notifications where message like '%No money has been sent%'),'student notified');
select throws_ok($$select public.decide_cancellation(case_id,'approved','landlord_failure',check_in,null,'duplicate','duplicate','open') from public.cancellation_decisions$$,'P0001','Refresh the case','approval cannot repeat');
select ok(exists(select from public.payment_statement where rent_kobo=10000050 and property_fees_kobo=250025 and landlord_due_kobo=10250075 and net_agency_kobo=699904 and agency_variance_kobo=-100 and reconciliation_status='difference' and approved_refund_kobo=10950079),'statement uses actual fees and preserves approved liability');
select ok((public.financial_summary('test',null,null,null)->>'service')::bigint=700004,'gross commission counted once');
select ok((public.financial_summary('live',null,null,null)->>'paid')::bigint=0,'test payments excluded from live figures');
select ok(exists(select from public.finance_case_report where refund_status='approved_not_sent' and agency_kobo=700004),'refund report shows unpaid liability');
select ok(not has_table_privilege('authenticated','public.payment_statement','select'),'statements require server authorisation');
select ok(not exists(select from public.own_room_collections('30000000-0000-4000-8000-000000000096')),'no test funds in landlord revenue');
select ok(exists(select from public.audit_events where action='refund_approved' and actor='owner@example.test' and new_value->>'execution'='disabled'),'decision audit records execution disabled');
select ok(exists(select from public.account_notifications where topic='cancellation' and message like '%No money has been sent%' and record_id in(select case_id from public.cancellation_decisions)),'decision links to case');
set local role service_role;
select ok((select count(*) from public.current_commission_bands)=6,'service reads active schedule');
select ok(exists(select from public.cancellation_register where refund_status='approved_not_sent'),'service reads approval');
select ok((public.financial_summary('test',null,null,null)->>'approved')::bigint=10950079,'service can run reporting RPC');
reset role;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000096',true);
select ok(exists(select from public.own_room_inventory('30000000-0000-4000-8000-000000000096') where occupied_count=0 and available_count=1),'cancellation returns actual room to availability');
rollback to cancellation;
select public.record_payment_exception('test','dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',null,'charge.reversed','124');
select ok(exists(select from public.financial_transactions where kind='reversal' and status='reversed' and related_id is not null),'payment reversal links to the original');
select throws_ok($$update public.financial_transactions set reason='overwrite'$$,'P0001','History is append-only','ledger immutable');
select throws_ok($$delete from public.audit_events$$,'P0001','History is append-only','audit immutable');
select public.reconcile_transaction(id,'adjustment',-1,'correction-test') from public.financial_transactions where kind='processing_charge';
select ok(exists(select from public.financial_transactions t join public.financial_transactions parent on t.related_id=parent.id where t.kind='adjustment' and t.actual_kobo=-1 and parent.actual_kobo=100),'adjustment links to unmodified original');
select ok(public.claim_payment_event(repeat('1',64),repeat('2',64),'test','charge.success','12','test',100,'NGN','11111111-1111-4111-8111-111111111191')='claimed','claim event');
select ok(public.claim_payment_event(repeat('1',64),repeat('2',64),'test','charge.success','12','test',100,'NGN',gen_random_uuid())='busy','concurrent duplicate rejected');
select public.finish_payment_event(repeat('1',64),'11111111-1111-4111-8111-111111111191',true);
select ok(public.claim_payment_event(repeat('1',64),repeat('2',64),'test','charge.success','12','test',100,'NGN',gen_random_uuid())='done','done event deduplicated');
select set_config('request.headers','{"x-agency-actor":"owner@example.test"}',true);
select throws_ok($$update public.provider_payment_accounts set status='disabled'$$,'P0001','Explanation required','require reason');
select set_config('request.headers','{"x-agency-actor":"second@example.test","x-agency-reason":"VGVzdCBjaGFuZ2U="}',true);
update public.provider_payment_accounts set status='disabled';
select ok(exists(select from public.audit_events where action='configure_paystack' and previous_value->>'status'='active' and new_value->>'status'='disabled' and actor_role='owner' and reason='Test change'),'attributable before and after');
select ok(count(distinct actor_id)=2,'distinct owners') from public.audit_events where action='configure_paystack';
select ok((public.audit_centre('{}',40,null,true)->>'total')::integer>0,'summary reads real events');
select ok(jsonb_array_length(public.audit_centre('{"section":"staff","role":"owner","action":"band_revised"}'))=1,'actor and action filters');
select ok(public.audit_centre('{"section":"finance","action":"payment_verified"}')->0->'payment'->>'commission_bps'='700','financial link to quote');
select ok(public.audit_centre('{"section":"finance","action":"payment_verified"}')->0->'payment'->>'landlord_settled_kobo'='10250075','financial link to actual settlement');
select ok(jsonb_array_length(public.audit_centre('{"section":"system","action":"charge.success"}'))=1,'signed webhook in system events');
select ok(jsonb_array_length(public.audit_centre('{"q":"irrelevant-nonexistent-test"}'))=0,'search results filtered');
select ok(not has_function_privilege('authenticated','public.audit_centre(jsonb,integer,jsonb,boolean)','execute'),'public denied audit RPC');
select ok(jsonb_array_length(public.audit_centre('{"section":"finance","severity":"critical","reference":"dccr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}'))>0,'financial severity and reference filters');
select ok(jsonb_array_length(public.audit_centre(jsonb_build_object('section','staff','actor_id',(select id from public.agency_staff where email='second@example.test'))))>0,'filter by individual owner');
select ok(jsonb_array_length(public.audit_centre('{"from":"2000-01-01","to":"2000-01-02"}'))=0,'historical range excludes current events');
select throws_ok($$insert into public.agency_payment_terms(provider_id,commission_bps,commission_base,service_fee_kobo,bearer)
 values('30000000-0000-4000-8000-000000000096',100,'rent',0,'subaccount')$$,'P0001','De Crown must absorb processor charges','landlord cannot bear the processing charge');
savepoint audit_outage;
create function pg_temp.fail_activity() returns trigger language plpgsql as $$ begin raise exception 'Test audit write failure';end $$;
create trigger simulate_outage before insert on public.audit_events for each row execute function pg_temp.fail_activity();
update public.provider_payment_accounts set status='pending';
select ok(exists(select from public.provider_payment_accounts where status='pending'),'audit outage does not block a validated operation');
select set_config('request.headers','{"x-agency-actor":"second@example.test"}',true);
select throws_ok($$update public.provider_payment_accounts set status='disabled'$$,'P0001','Explanation required','audit outage cannot bypass required explanations');
rollback to audit_outage;
update public.agency_staff set role='support' where email='owner@example.test';
select ok(exists(select from public.agency_notifications where queue='activity' and topic='security'),'security alert for owner');
select ok(jsonb_array_length(public.audit_centre('{"section":"security","action":"role_changed"}'))=1,'security log role changes');
select set_config('request.headers','{"x-agency-actor":"owner@example.test","x-agency-reason":"VGVzdCBjaGFuZ2U="}',true);
select throws_ok($$select public.register_agency_property('30000000-0000-4000-8000-000000000096','10000000-0000-4000-8000-000000000096','Agency intake','Malete','New draft')$$,'P0001','Property staff required','support cannot register a property');
select throws_ok($$update public.provider_payment_accounts set status='active'$$,'P0001','Finance permission required','support cannot update paystack');
select ok(exists(select from public.audit_events where actor='owner@example.test' and actor_role='owner' and action='configure_paystack'),'historical role preserved');
select throws_ok($$select public.reconcile_transaction(id,'review',null,'case-evidence') from public.financial_transactions where kind='processing_charge'$$,'P0001','Finance permission required','support cannot reconcile');
set local role service_role;
insert into public.audit_events(actor,action,entity,record_id,result) values('untrusted','configure_paystack','provider_payment_accounts','unknown','failure');
reset role;
select ok(exists(select from public.audit_events where actor='owner@example.test' and actor_role='support' and action='configure_paystack' and result='failure'),'failed action records server identity and role');
select throws_ok($$select public.audit_centre()$$,'42501','Owner permission required','support cannot read owner records');
select * from finish();
rollback;
