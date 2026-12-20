-- close_admin_case runs with the caller’s privileges.
grant select, update on public.reports, public.support_requests to service_role;
