begin;
select plan(20);
insert into public.universities (id, name, slug, city, state) values
  ('10000000-0000-4000-8000-000000000095', 'Room Approval Test', 'room-approval-test', 'Ilorin', 'Kwara');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at) values
  ('20000000-0000-4000-8000-000000000095', 'authenticated', 'authenticated', 'room-approval@example.test', '', now());
insert into public.providers (id, profile_id, provider_type, verification_status, display_name) values
  ('30000000-0000-4000-8000-000000000095', '20000000-0000-4000-8000-000000000095', 'landlord', 'verified', 'Room Approval');
insert into public.properties (id, provider_id, university_id, name, slug, area, verification_status, publication_status) values
  ('40000000-0000-4000-8000-000000000095', '30000000-0000-4000-8000-000000000095', '10000000-0000-4000-8000-000000000095', 'Room Approval', 'room-approval-test', 'Ilorin', 'verified', 'published');
insert into public.room_types (id, property_id, name, annual_rent, capacity) values
  ('50000000-0000-4000-8000-000000000095', '40000000-0000-4000-8000-000000000095', 'Studio', 100000, 1);
insert into public.property_detail_submissions (id, property_id, provider_id, status, photos_published_at, proposed_room_type_name, reported_physical_room_count, proposed_room_ranges) values
  ('60000000-0000-4000-8000-000000000095', '40000000-0000-4000-8000-000000000095', '30000000-0000-4000-8000-000000000095', 'approved', now(), 'Studio', 2, '[{"prefix":"A","start":1,"end":2,"width":2}]');
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', 1)$$, 'P0001', 'Trusted agency server access is required.', 'only agency can publish and register');
select throws_ok($$select public.register_verified_room_batch('50000000-0000-4000-8000-000000000095',array['C01'],'available','private',1,array[]::text[])$$, 'P0001', 'Trusted agency server access is required.', 'only the agency can register a room batch');
select set_config('request.jwt.claim.role', 'service_role', true);
select throws_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', null)$$, 'P0001', 'Confirm the maximum occupants for the proposed rooms.', 'capacity must be confirmed');
select lives_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', 1)$$, 'publication creates proposed rooms');
select is((select count(*)::integer from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095' and room_code in ('A01', 'A02') and max_occupancy=1 and capacity_verified_at is not null), 2, 'both rooms are verified with one place');
select lives_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', 1)$$, 'retry is safe');
select is((select count(*)::integer from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095'), 2, 'retry creates no duplicates');
select throws_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', 2)$$, 'P0001', 'An existing room conflicts with the approved room proposal.', 'conflicting capacity never overwrites existing rooms');
select lives_ok($$select public.set_admin_room_proposal('60000000-0000-4000-8000-000000000095', null, '["A01","A02","A03"]', 'admin@example.test')$$, 'administrator can confirm the proposed room list');
select is((select proposed_room_ranges->0->>'prefix' from public.property_detail_submissions where id='60000000-0000-4000-8000-000000000095'), 'A', 'landlord proposal is preserved');
select throws_ok($$select public.set_admin_room_proposal('60000000-0000-4000-8000-000000000095', null, '["A01"]', 'admin@example.test')$$, 'P0001', 'The room list has changed. Refresh and try again.', 'stale room-list edits are rejected');
select lives_ok($$select public.publish_property_with_rooms('60000000-0000-4000-8000-000000000095', '', 1)$$, 'an additional confirmed room is created');
select is((select count(*)::integer from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095'), 3, 'the confirmed room list is used');
select lives_ok($$select public.rename_property_room((select id from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095' and room_code='A03'), 'A03', 'B03')$$, 'an unbooked room can be renamed');
select throws_ok($$select public.rename_property_room((select id from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095' and room_code='B03'), 'B03', 'A01')$$, 'P0001', 'That room name is already in use.', 'duplicate room names are rejected');
select lives_ok($$select public.register_verified_room_batch('50000000-0000-4000-8000-000000000095',array['C01','C02'],'available','private',1,array[]::text[])$$, 'registers a batch of rooms');
select is((select count(*)::integer from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095' and room_code in ('C01','C02')), 2, 'both rooms in the batch are created');
select throws_ok($$select public.register_verified_room_batch('50000000-0000-4000-8000-000000000095',array['C03','C01'],'available','private',1,array[]::text[])$$, 'P0001', 'A room name is already registered for this property.', 'existing room names reject the batch');
select is((select count(*)::integer from public.property_rooms where property_id='40000000-0000-4000-8000-000000000095' and room_code='C03'), 0, 'a conflict leaves no partially registered rooms');
select throws_ok($$select public.register_verified_room_batch('50000000-0000-4000-8000-000000000095',array['D01','d01'],'available','private',1,array[]::text[])$$, 'P0001', 'Room names must be unique and between 1 and 80 characters.', 'duplicate names are rejected without regard to case');
select * from finish();
rollback;
