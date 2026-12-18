-- Inspection update triggers invoke this helper even for the trusted server
-- role. Grant only the schema access and helper execution needed by them.
grant usage on schema private to service_role;
grant execute on function private.is_admin() to service_role;
