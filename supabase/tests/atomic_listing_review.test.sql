begin;

select plan(23);

insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000091', 'Review Test University',
  'review-test-university', 'Malete', 'Kwara');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values ('20000000-0000-4000-8000-000000000091', 'authenticated', 'authenticated',
  'review-test-owner@example.test', '', now());
update public.profiles set phone='+2348012345678',listing_phone_validated=true
where id='20000000-0000-4000-8000-000000000091';
insert into public.providers (id, profile_id, provider_type, display_name)
values ('30000000-0000-4000-8000-000000000091',
  '20000000-0000-4000-8000-000000000091', 'landlord', 'Review Test Owner');
insert into public.properties (id, provider_id, university_id, name, slug, area, description, publication_status)
values
  ('40000000-0000-4000-8000-000000000091', '30000000-0000-4000-8000-000000000091',
    '10000000-0000-4000-8000-000000000091', 'Review Test One', 'review-test-one', 'Malete', 'A sufficiently long property description', 'pending_review'),
  ('40000000-0000-4000-8000-000000000092', '30000000-0000-4000-8000-000000000091',
    '10000000-0000-4000-8000-000000000091', 'Review Test Two', 'review-test-two', 'Malete', 'A sufficiently long property description', 'pending_review'),
  ('40000000-0000-4000-8000-000000000093', '30000000-0000-4000-8000-000000000091',
    '10000000-0000-4000-8000-000000000091', 'Review Test Three', 'review-test-three', 'Malete', 'A sufficiently long property description', 'pending_review');
insert into public.property_images (property_id, storage_path)
values
  ('40000000-0000-4000-8000-000000000091', 'test/review-one.jpg'),
  ('40000000-0000-4000-8000-000000000093', 'test/review-three.jpg');

select ok(not has_function_privilege('anon', 'public.record_listing_review(text,uuid,text)', 'execute'),
  'anonymous users cannot execute listing reviews');
select ok(not has_function_privilege('authenticated', 'public.record_listing_review(text,uuid,text)', 'execute'),
  'authenticated users cannot execute listing reviews');
select ok(has_function_privilege('service_role', 'public.record_listing_review(text,uuid,text)', 'execute'),
  'the service role may execute listing reviews');

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('app.listing_review', 'on', true);
select throws_ok(
  $$update public.properties set publication_status = 'published', verification_status = 'verified',
    published_at = now() where id = '40000000-0000-4000-8000-000000000091'$$,
  'P0001', 'This property is locked for full editing.',
  'an authenticated user cannot bypass the property guard using the review flag'
);
select set_config('app.listing_review', 'off', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select throws_ok(
  $$update public.properties set publication_status = 'published', verification_status = 'verified',
    published_at = now() where id = '40000000-0000-4000-8000-000000000091'$$,
  'P0001', 'This property is locked for full editing.',
  'the service role cannot publish outside the review operation'
);
select set_config('app.listing_review', 'on', true);
select throws_ok(
  $$update public.properties set name = 'Changed', publication_status = 'published',
    verification_status = 'verified', published_at = now()
    where id = '40000000-0000-4000-8000-000000000091'$$,
  'P0001', 'This property is locked for full editing.',
  'the review operation cannot change unrelated property fields'
);
select set_config('app.listing_review', 'off', true);
select throws_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000091', null)$$,
  'P0001', 'Verify the provider before publishing this property.',
  'an unverified provider cannot have a listing published'
);
select lives_ok(
  $$select public.record_listing_review('provider_verified', '30000000-0000-4000-8000-000000000091', 'Reviewed')$$,
  'provider verification succeeds'
);
select is((select count(*)::integer from public.verification_events
  where provider_id = '30000000-0000-4000-8000-000000000091' and action = 'provider_verified'),
  1, 'provider verification is audited');
select lives_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000091', 'Reviewed')$$,
  'a pending property of a verified provider can be published'
);
select is((select publication_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000091'), 'published', 'the listing is published');
select is((select verification_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000091'), 'verified', 'the listing is verified');
select is((select count(*)::integer from public.verification_events
  where property_id = '40000000-0000-4000-8000-000000000091' and action = 'property_published'),
  1, 'publication is audited');
select throws_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000091', null)$$,
  'P0001', 'This property is no longer awaiting review.',
  'a stale listing cannot be published twice'
);
select throws_ok(
  $$select public.record_listing_review('property_rejected', '40000000-0000-4000-8000-000000000092', 'no')$$,
  'P0001', 'Add a short reason before rejecting the property.',
  'rejection requires feedback'
);
select lives_ok(
  $$select public.record_listing_review('property_rejected', '40000000-0000-4000-8000-000000000092', 'Needs corrections')$$,
  'a pending property can be rejected with feedback'
);
select is((select publication_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000092'), 'rejected', 'the listing is rejected');
select is((select count(*)::integer from public.verification_events
  where property_id = '40000000-0000-4000-8000-000000000092' and action = 'property_rejected'
    and notes = 'Needs corrections'), 1, 'rejection and its feedback are audited');

create function pg_temp.reject_test_audit() returns trigger language plpgsql as $$
begin
  if new.property_id = '40000000-0000-4000-8000-000000000093'::uuid
     or new.provider_id = '30000000-0000-4000-8000-000000000091'::uuid then
    raise exception 'Forced audit failure';
  end if;
  return new;
end;
$$;
create trigger reject_test_audit before insert on public.verification_events
for each row execute function pg_temp.reject_test_audit();

select throws_ok(
  $$select public.record_listing_review('property_published', '40000000-0000-4000-8000-000000000093', null)$$,
  'P0001', 'Forced audit failure', 'an audit failure aborts publication'
);
select is((select publication_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000093'),
  'pending_review', 'publication rolls back when the audit insert fails');
select is((select verification_status::text from public.properties
  where id = '40000000-0000-4000-8000-000000000093'),
  'unverified', 'property verification rolls back when the audit insert fails');

update public.providers set verification_status = 'unverified'
where id = '30000000-0000-4000-8000-000000000091';
select throws_ok(
  $$select public.record_listing_review('provider_verified', '30000000-0000-4000-8000-000000000091', null)$$,
  'P0001', 'Forced audit failure', 'an audit failure aborts provider verification'
);
select is((select verification_status::text from public.providers
  where id = '30000000-0000-4000-8000-000000000091'),
  'unverified', 'provider verification rolls back when the audit insert fails');

select * from finish();
rollback;
