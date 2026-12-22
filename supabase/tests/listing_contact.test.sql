begin;
select plan(9);
insert into auth.users(id,email) values ('a0000000-0000-4000-8000-000000000001','listing-owner@example.test');
insert into public.universities(id,name,slug,city,state)
 values('a0000000-0000-4000-8000-000000000002','Contact University','contact-university','Malete','Kwara');
select set_config('request.jwt.claim.role','service_role',true);
select throws_ok($$select public.save_landlord_contact('a0000000-0000-4000-8000-000000000001',
 'invalid','Test owner',true)$$,'P0001','Valid landlord contact required.','invalid number fails');
select ok(not exists(select from public.providers where profile_id='a0000000-0000-4000-8000-000000000001'),'failed onboarding is atomic');
create temporary table owner_record as select public.save_landlord_contact(
 'a0000000-0000-4000-8000-000000000001','+2348012345678','Test owner',true) provider;
select ok(exists(select from public.profiles where id='a0000000-0000-4000-8000-000000000001'
 and role='provider' and phone='+2348012345678' and listing_phone_validated),'contact stored on promoted profile');
select ok(not has_function_privilege('authenticated','public.save_landlord_contact(uuid,text,text,boolean)','EXECUTE')
 and not has_column_privilege('authenticated','public.profiles','listing_phone_validated','UPDATE'),
 'browser clients cannot attest to their phone format');
insert into public.properties(id,provider_id,university_id,name,slug,area)
 select 'a0000000-0000-4000-8000-000000000003',provider,'a0000000-0000-4000-8000-000000000002',
 'Contact Residence','contact-residence','Malete' from owner_record;
insert into public.property_detail_submissions(id,property_id,provider_id,reported_physical_room_count)
 select 'a0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000003',provider,1 from owner_record;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.profiles set phone='+11111111111' where id=auth.uid();
reset role;
select ok(not (select listing_phone_validated from public.profiles where id=auth.uid()),'direct edits invalidate prior validation');
select throws_ok($$select public.submit_property_details('a0000000-0000-4000-8000-000000000004')$$,
 'P0001','Save a valid landlord phone number in Account settings before submitting.','direct RPC cannot bypass phone');
select set_config('request.jwt.claim.role','service_role',true);
select throws_ok($$update public.properties set publication_status='pending_review'
 where id='a0000000-0000-4000-8000-000000000003'$$,'P0001',
 'Save a valid landlord phone number in Account settings before submitting.','direct listing change cannot bypass phone');
select ok(public.save_landlord_contact('a0000000-0000-4000-8000-000000000001','+442079460958','New name',false)
 =(select provider from owner_record),'international contact update preserves provider');
select set_config('request.jwt.claim.role','authenticated',true);
select ok(public.submit_property_details('a0000000-0000-4000-8000-000000000004')
 ='a0000000-0000-4000-8000-000000000003','validated provider can submit the draft');
select * from finish();
rollback;
