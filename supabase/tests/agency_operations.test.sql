begin;
select plan(48);
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.headers','{"x-agency-actor":"reviewer@example.test"}',true);

insert into auth.users(id,email,raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111191','agency-provider@example.test','{}'),
 ('22222222-2222-4222-8222-222222222292','agency-student@example.test','{}');
insert into public.universities(name,slug,city,state) values ('Agency University','agency-test','Ilorin','Kwara');
insert into public.providers(profile_id,provider_type,display_name)
values ('11111111-1111-4111-8111-111111111191','landlord','Agency Test Owner');
insert into public.properties(provider_id,university_id,name,slug,area,publication_status,verification_status,published_at)
select p.id,u.id,'Agency Test Listing','agency-test-listing','East','published','verified',now()
from public.providers p,public.universities u where u.slug='agency-test' and p.profile_id='11111111-1111-4111-8111-111111111191';
insert into public.inspection_requests(student_user_id,property_id,preferred_date,contact_phone)
select '22222222-2222-4222-8222-222222222292',id,current_date+5,'08000000000' from public.properties where slug='agency-test-listing';
update public.inspection_requests set status='confirmed' where student_user_id='22222222-2222-4222-8222-222222222292';
insert into public.support_requests(id,user_id,contact_email,category,subject,message)
values ('33333333-3333-4333-8333-333333333393','22222222-2222-4222-8222-222222222292','agency-student@example.test','other','Ticket','Test ticket with long body.');
insert into public.support_messages(request_id,sender,message) values ('33333333-3333-4333-8333-333333333393','agency','reply');
insert into public.support_assignments values ('33333333-3333-4333-8333-333333333393','reviewer@example.test');

select ok((select count(*)=2 from public.account_notifications where topic='inspection' and message like '%Agency Test Listing%'),'student and provider notified');
select ok(exists(select from public.account_notifications where topic='listing' and property_id=(select id from public.properties where slug='agency-test-listing')),'landlord publication notification has property link');
update auth.users set email_confirmed_at=now() where id='22222222-2222-4222-8222-222222222292';
select ok(exists(select from public.account_notifications where topic='confirmation' and recipient='22222222-2222-4222-8222-222222222292'),'confirmation notice after confirmed address');
savepoint notices;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222292',true);
select ok(not public.read_account_notice((select id from public.account_notifications where topic='listing' limit 1),true),'cannot mark another recipients notice');
set local role authenticated;
select ok(public.read_account_notice((select id from public.account_notifications where topic='confirmation'),true),'can mark own notification read');
select ok(exists(select from public.account_notifications where topic='confirmation' and read_at is not null),'read state persisted');
select ok(public.read_account_notice((select id from public.account_notifications where topic='confirmation'),false),'can mark own notification unread');
select ok(not exists(select from public.account_notifications where recipient<>auth.uid() or read_at is not null),'RLS blocks other inboxes');
rollback to notices;
select ok(exists(select from public.agency_notifications where queue='operations' and record_id='33333333-3333-4333-8333-333333333393'),'ticket notice');
select ok(exists(select from public.search_directory('properties','agency test owner','published',0,null) d join public.properties p on p.id=d.id where p.slug='agency-test-listing'),'search by provider');
select ok((select public.disable_listing(id,updated_at,'Reason') from public.properties where slug='agency-test-listing'),'archive once');
select ok(not (select public.disable_listing(id,updated_at,'Reason') from public.properties where slug='agency-test-listing'),'stale archive rejected');
select ok(exists(select from public.audit_events where action='archive' and actor='reviewer@example.test'),'archive attributed');
set local role service_role;
select ok(public.close_admin_case('support','33333333-3333-4333-8333-333333333393','resolved','fixed'),'close with note');
reset role;
select ok(not has_table_privilege('authenticated','public.audit_events','select'),'private audit');
select ok(not has_table_privilege('authenticated','public.application_documents','select'),'private files');
select ok(not has_table_privilege('anon','public.agency_occupancy','select'),'private reporting');
select ok(not has_function_privilege('authenticated','public.disable_listing(uuid,timestamptz,text)','execute'),'trusted archive only');
select throws_ok($$insert into public.support_messages(request_id,sender,message) values ('33333333-3333-4333-8333-333333333393','agency','closed')$$,'P0001','Closed request','closed case rejects replies');

insert into public.room_types(property_id,name,annual_rent) select id,'Single',5000 from public.properties where slug='agency-test-listing';
insert into public.academic_sessions(university_id,name,starts_on,ends_on,status) select id,'Future',date '2090-01-01',date '2090-12-31','open' from public.universities where slug='agency-test';
insert into public.accommodation_applications(student_id,property_id,room_type_id,session_id)
select '22222222-2222-4222-8222-222222222292',r.property_id,r.id,s.id from public.room_types r join public.properties p on p.id=r.property_id join public.academic_sessions s on s.university_id=p.university_id where p.slug='agency-test-listing' and s.name='Future';
update public.accommodation_applications set status='changes_requested',feedback='Request evidence'
where student_id='22222222-2222-4222-8222-222222222292';
select ok(not has_function_privilege('authenticated','public.decide_evidence(uuid,uuid,timestamptz,text,text)','execute'),'cannot review own evidence');
select ok(not has_function_privilege('authenticated','public.admin_overview_counts()','execute'),'admin counts restricted');
select ok((public.admin_overview_counts()->>'published')::int>=0,'overview returns aggregate counts');
select ok((select bool_and(public.record_staff_login(repeat('a',64),false)) from generate_series(1,5)),'first five login attempts counted');
select ok(not public.record_staff_login(repeat('a',64),true),'locked even with valid credentials');
update private.staff_login_windows set expires_at=now()-interval '1 second' where account_hash=repeat('a',64);
select ok(public.record_staff_login(repeat('a',64),true),'lock expires');
insert into storage.objects(bucket_id,name) values ('application_documents','22222222-2222-4222-8222-222222222292/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
create temporary view test_app as select id, submitted_at from public.accommodation_applications where student_id='22222222-2222-4222-8222-222222222292';
select ok(not public.attach_application_file('11111111-1111-4111-8111-111111111191',(select id from test_app),null,null,'passport_photo','22222222-2222-4222-8222-222222222292/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','image/webp'),'other student cannot upload');
select ok(public.attach_application_file('22222222-2222-4222-8222-222222222292',(select id from test_app),null,null,'passport_photo','22222222-2222-4222-8222-222222222292/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','image/webp'),'passport attached');
select ok(not public.decide_evidence(id,null,submitted_at,'eligible','Early approval'), 'pending passport blocks approval') from test_app;
select ok(public.decide_evidence(id,(select d.id from public.application_documents d where d.application_id=t.id),submitted_at,'approved','Checked'),'review passport') from test_app t;
select ok(public.decide_evidence(id,null,submitted_at,'eligible','Approved'),'review application') from test_app;
select ok(not public.decide_evidence(id,null,submitted_at,'ineligible','Stale'),'completed decision stays final') from test_app;
select ok(not has_table_privilege('authenticated','public.stay_directory','select'),'no broad reads of tenants');
select ok(not has_table_privilege('anon','public.agency_publications','select'),'no public documents');
select ok(not exists(select from storage.buckets where id in ('application_documents','agency-publications') and public),'private storage only');
select throws_ok($$insert into public.portal_requests(requester,property_id,kind,details)
select '22222222-2222-4222-8222-222222222292',id,'pause','Pause please' from public.properties where slug='agency-test-listing'$$,'P0001','Wrong provider','reject cross-account property changes');
insert into public.portal_requests(requester,property_id,kind,details,amount_naira,effective_on,price_target)
select '11111111-1111-4111-8111-111111111191',id,'rent','Single room',200000,current_date+5,(select id from public.room_types where property_id=properties.id and name='Single') from public.properties where slug='agency-test-listing';
update public.portal_requests set status='approved',feedback='Approved for review' where requester='11111111-1111-4111-8111-111111111191';
select ok(exists(select from public.account_notifications where recipient='11111111-1111-4111-8111-111111111191' and message like 'rent request approved%'),'approved proposal notifies provider');
insert into public.agency_publications(property_id,category,title,object_path,audience)
select id,'inspection','Inspection report','test-path','provider' from public.properties where slug='agency-test-listing';
select ok(exists(select from public.agency_publications where object_path='test-path' and recipient='11111111-1111-4111-8111-111111111191'),'publication recipient derived from ownership');
select ok(not has_table_privilege('authenticated','public.agency_staff','select') and not has_table_privilege('anon','public.agency_staff','select'),'staff credentials are private');
select ok(has_table_privilege('service_role','public.reports','update') and has_table_privilege('service_role','public.support_requests','update'),'case update grants');
set local role service_role;
select set_config('request.headers','{"x-agency-actor":"bootstrap"}',true);
insert into public.agency_staff(email,full_name,role,password_hash,must_reset) values('owner@example.test','Owner','owner','fixture-hash',false);
select set_config('request.headers','{"x-agency-actor":"owner@example.test","x-agency-reason":"VGVzdCBjaGFuZ2U="}',true);
insert into public.agency_staff(email,full_name,role,password_hash,invited_by) values('staff@example.test','Staff','support','fixture-hash','owner@example.test');
create temp table original_session as select session_version from public.agency_staff where email='staff@example.test';
update public.agency_staff set role='manager' where email='staff@example.test';
select ok((select session_version<>(select session_version from original_session) from public.agency_staff where email='staff@example.test'),'role changes invalidate sessions');
select throws_ok($$update public.agency_staff set status='disabled' where email='owner@example.test'$$,'P0001','Cannot change own access','prevent self lockout');
select set_config('request.headers','{"x-agency-actor":"staff@example.test"}',true);
update public.agency_staff set password_hash='different-hash',must_reset=false where email='staff@example.test';
select throws_ok($$update public.agency_staff set role='support' where email='owner@example.test'$$,'P0001','Active owner required','manager cannot edit owner');
select ok((select count(*)=4 and bool_and(detail not like '%-hash%') from public.audit_events where entity='agency_staff'),'staff changes audited without passwords');
reset role;
select set_config('request.headers','{"x-agency-actor":"reviewer@example.test"}',true);
select ok(exists(select from public.room_types r join public.properties p on p.id=r.property_id where p.slug='agency-test-listing' and r.annual_rent=5000),'future price unchanged');
insert into public.property_fees(room_type_id,label,amount)
select r.id,'Electricity',100 from public.room_types r join public.properties p on p.id=r.property_id where p.slug='agency-test-listing';
select throws_ok($$insert into public.portal_requests(requester,property_id,kind,details,amount_naira,effective_on,price_target)
select '11111111-1111-4111-8111-111111111191',id,'fee','Invalid fee',500,current_date,gen_random_uuid() from public.properties where slug='agency-test-listing'$$,'P0001','Invalid pricing target','cannot target a different fee');
insert into public.portal_requests(requester,property_id,kind,details,amount_naira,effective_on,price_target)
select '11111111-1111-4111-8111-111111111191'::uuid,p.id,'fee','New fee',250,(now() at time zone 'Africa/Lagos')::date,f.id from public.properties p join public.room_types r on r.property_id=p.id join public.property_fees f on f.room_type_id=r.id where p.slug='agency-test-listing'
union all
select '11111111-1111-4111-8111-111111111191'::uuid,p.id,'rent','New rent',7500,(now() at time zone 'Africa/Lagos')::date,r.id from public.properties p join public.room_types r on r.property_id=p.id where p.slug='agency-test-listing';
set local role service_role;
update public.portal_requests set status='approved',feedback='Approved' where status='pending' and requester='11111111-1111-4111-8111-111111111191';
reset role;
select ok(exists(select from public.room_types r join public.properties p on p.id=r.property_id join public.property_fees f on f.room_type_id=r.id where p.slug='agency-test-listing' and r.annual_rent=7500 and f.amount=250),'due rent and fees applied');
select private.apply_due_pricing();
select ok((select count(*)=2 from public.price_applications a join public.portal_requests p on p.id=a.request_id where p.requester='11111111-1111-4111-8111-111111111191' and a.outcome='applied'),'scheduled execution is idempotent');
select ok(not has_function_privilege('authenticated','private.apply_due_pricing()','execute'),'pricing scheduler private');
select * from finish();
rollback;
