begin;

select plan(6);

insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000078', 'Photo Policy University',
  'photo-policy-university', 'Malete', 'Kwara');

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('20000000-0000-4000-8000-000000000078', 'authenticated', 'authenticated',
    'photo-policy-owner@example.test', '', now()),
  ('20000000-0000-4000-8000-000000000079', 'authenticated', 'authenticated',
    'photo-policy-other@example.test', '', now());

update public.profiles set role = 'provider'
where id in ('20000000-0000-4000-8000-000000000078',
  '20000000-0000-4000-8000-000000000079');

insert into public.providers (id, profile_id, provider_type, display_name)
values
  ('30000000-0000-4000-8000-000000000078',
    '20000000-0000-4000-8000-000000000078', 'landlord', 'Photo Owner'),
  ('30000000-0000-4000-8000-000000000079',
    '20000000-0000-4000-8000-000000000079', 'landlord', 'Other Landlord');

insert into public.properties (id, provider_id, university_id, name, slug, area)
values
  ('40000000-0000-4000-8000-000000000078', '30000000-0000-4000-8000-000000000078',
    '10000000-0000-4000-8000-000000000078', 'Owner Property', 'photo-policy-owner', 'Malete'),
  ('40000000-0000-4000-8000-000000000079', '30000000-0000-4000-8000-000000000079',
    '10000000-0000-4000-8000-000000000078', 'Other Property', 'photo-policy-other', 'Malete'),
  ('40000000-0000-4000-8000-000000000080', '30000000-0000-4000-8000-000000000078',
    '10000000-0000-4000-8000-000000000078', 'Approved Property', 'photo-policy-approved', 'Malete');

insert into public.property_detail_submissions (id, property_id, provider_id, status)
values
  ('50000000-0000-4000-8000-000000000078', '40000000-0000-4000-8000-000000000078',
    '30000000-0000-4000-8000-000000000078', 'draft'),
  ('50000000-0000-4000-8000-000000000079', '40000000-0000-4000-8000-000000000079',
    '30000000-0000-4000-8000-000000000079', 'draft'),
  ('50000000-0000-4000-8000-000000000080', '40000000-0000-4000-8000-000000000080',
    '30000000-0000-4000-8000-000000000078', 'approved');

insert into storage.objects (bucket_id, name)
values ('property-detail-staging',
  '40000000-0000-4000-8000-000000000079/50000000-0000-4000-8000-000000000079/other.jpg');

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000078', true);
set local role authenticated;

select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('property-detail-staging',
    '40000000-0000-4000-8000-000000000078/50000000-0000-4000-8000-000000000078/photo.jpg')$$,
  'an owner can upload to their own draft'
);

select is(
  (select count(*)::integer from storage.objects where bucket_id = 'property-detail-staging'
    and name = '40000000-0000-4000-8000-000000000078/50000000-0000-4000-8000-000000000078/photo.jpg'),
  1, 'an owner can read their own staged photo'
);

select is(
  (select count(*)::integer from storage.objects where bucket_id = 'property-detail-staging'
    and name = '40000000-0000-4000-8000-000000000079/50000000-0000-4000-8000-000000000079/other.jpg'),
  0, 'another landlord cannot read the photo'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('property-detail-staging',
    '40000000-0000-4000-8000-000000000079/50000000-0000-4000-8000-000000000079/upload.jpg')$$,
  '42501', null, 'another landlord cannot upload to the draft'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('property-detail-staging',
    '40000000-0000-4000-8000-000000000078/50000000-0000-4000-8000-000000000079/mismatch.jpg')$$,
  '42501', null, 'a mismatched property and submission cannot be used'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('property-detail-staging',
    '40000000-0000-4000-8000-000000000080/50000000-0000-4000-8000-000000000080/upload.jpg')$$,
  '42501', null, 'an owner cannot upload to an approved submission'
);

select * from finish();
rollback;
