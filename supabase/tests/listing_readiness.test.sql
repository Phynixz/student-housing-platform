begin;

select plan(10);

insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000081', 'Readiness Test University',
  'readiness-test-university', 'Malete', 'Kwara');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values ('20000000-0000-4000-8000-000000000081', 'authenticated', 'authenticated',
  'readiness-test-owner@example.test', '', now());
update public.profiles set phone='+2348012345678',listing_phone_validated=true
where id='20000000-0000-4000-8000-000000000081';
insert into public.providers (id, profile_id, provider_type, display_name, verification_status)
values ('30000000-0000-4000-8000-000000000081',
  '20000000-0000-4000-8000-000000000081', 'landlord', 'Readiness Owner', 'verified');
insert into public.properties (id, provider_id, university_id, name, slug, area, description, publication_status, verification_status)
values
  ('40000000-0000-4000-8000-000000000081', '30000000-0000-4000-8000-000000000081',
   '10000000-0000-4000-8000-000000000081', 'Readiness One', 'readiness-one', 'Malete', '', 'draft', 'unverified'),
  ('40000000-0000-4000-8000-000000000082', '30000000-0000-4000-8000-000000000081',
   '10000000-0000-4000-8000-000000000081', 'Readiness Two', 'readiness-two', 'Malete', '', 'pending_review', 'pending'),
  ('40000000-0000-4000-8000-000000000083', '30000000-0000-4000-8000-000000000081',
   '10000000-0000-4000-8000-000000000081', 'Readiness Three', 'readiness-three', 'Malete', 'A sufficiently long property description', 'pending_review', 'pending'),
  ('40000000-0000-4000-8000-000000000084', '30000000-0000-4000-8000-000000000081',
   '10000000-0000-4000-8000-000000000081', 'Readiness Four', 'readiness-four', 'Malete', 'A sufficiently long property description', 'pending_review', 'pending');
insert into public.property_images (property_id, storage_path)
values ('40000000-0000-4000-8000-000000000084', 'test/readiness.jpg'),
  ('40000000-0000-4000-8000-000000000082', 'test/readiness-short.jpg');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000081', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok(
  $$update public.properties set publication_status = 'pending_review', verification_status = 'pending'
    where id = '40000000-0000-4000-8000-000000000081'$$,
  'P0001', 'At least one photo is required.',
  'a listing without a photo cannot be submitted'
);
select set_config('request.jwt.claim.role', 'service_role', true);
select lives_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000082', null)$$,
  'an empty description does not prevent publication'
);
select throws_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000083', null)$$,
  'P0001', 'At least one photo is required.',
  'a listing without photos cannot be published'
);
select is((select count(*)::integer from public.verification_events
  where property_id = '40000000-0000-4000-8000-000000000083'),
  0, 'failed publication leaves no audit success event');
select lives_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000084', null)$$,
  'a complete legacy listing can be published'
);
select is((select publication_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000084'), 'published', 'the complete listing is published');
select throws_ok(
  $$delete from public.property_images where property_id = '40000000-0000-4000-8000-000000000084'$$,
  'P0001', 'A listing in review or published must retain at least one photo.',
  'the last photo cannot be removed after publication'
);
insert into public.property_detail_submissions (property_id, provider_id, status, reported_physical_room_count, proposed_room_type_name, proposed_annual_rent, proposed_required_fees)
values ('40000000-0000-4000-8000-000000000083', '30000000-0000-4000-8000-000000000081', 'pending_review', 1, 'Single room', 100000, '[]'::jsonb);
select throws_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000083', null)$$,
  'P0001', 'Property details must be approved before listing review.',
  'an unresolved details submission prevents publication'
);
select lives_ok(
  $$select public.record_listing_review('property_rejected', '40000000-0000-4000-8000-000000000083', 'Needs corrections')$$,
  'an incomplete listing can still be returned for correction'
);
select is((select publication_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000083'), 'rejected', 'returning a listing preserves the correction workflow');

select * from finish();
rollback;
