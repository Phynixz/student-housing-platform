begin;
select plan(8);
insert into public.universities (id, name, slug, city, state)
values ('10000000-0000-4000-8000-000000000092', 'Calendar Automation Test', 'calendar-automation-test', 'Ilorin', 'Kwara');
insert into public.academic_sessions (id, university_id, name, starts_on, ends_on, status, automatic)
values ('20000000-0000-4000-8000-000000000092', '10000000-0000-4000-8000-000000000092', 'Automation seed',
  ((now() at time zone 'Africa/Lagos')::date - 30),
  (((now() at time zone 'Africa/Lagos')::date - 30) + interval '1 year')::date, 'draft', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select throws_ok($$select public.update_academic_session_dates('20000000-0000-4000-8000-000000000092', current_date, current_date + 1, current_date, current_date + 2)$$,
  'P0001', 'Trusted agency server access is required.', 'date editing requires the agency server');
select set_config('request.jwt.claim.role', 'service_role', true);
select throws_ok($$select public.update_academic_session_dates('20000000-0000-4000-8000-000000000092', current_date, current_date + 1, current_date, current_date + 2)$$,
  'P0001', 'Academic session dates have changed. Refresh and try again.', 'stale date edits are rejected');
select lives_ok($$select private.refresh_automatic_academic_sessions()$$, 'scheduled refresh succeeds');
select is((select status from public.academic_sessions where id='20000000-0000-4000-8000-000000000092'), 'open', 'a scheduled current draft opens');
select is((select count(*)::integer from public.academic_sessions where university_id='10000000-0000-4000-8000-000000000092'), 2, 'one following-year draft is created');
select lives_ok($$select private.refresh_automatic_academic_sessions()$$, 'repeated refresh succeeds');
select is((select count(*)::integer from public.academic_sessions where university_id='10000000-0000-4000-8000-000000000092'), 2, 'repeated refresh does not duplicate the next session');
select public.set_academic_session_status('20000000-0000-4000-8000-000000000092', 'closed');
select is((select automatic from public.academic_sessions where id='20000000-0000-4000-8000-000000000092'), false, 'a manual closure pauses automation');
select * from finish();
rollback;
