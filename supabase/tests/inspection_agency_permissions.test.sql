begin;
select plan(3);
select ok(has_schema_privilege('service_role', 'private', 'usage'), 'trusted server role can resolve the inspection authorization helper');
select ok(has_function_privilege('service_role', 'private.is_admin()', 'execute'), 'trusted server role can execute the inspection authorization helper');
select is((select count(*)::integer from pg_policies where schemaname = 'public' and tablename = 'inspection_requests' and policyname = 'providers can update requests for own properties'), 0, 'landlords cannot update inspection requests');
select * from finish();
rollback;
