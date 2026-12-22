-- Run with the repository CLI's db query --read-only on the confirmed test project.
-- Works before and after the pending migrations. Missing postflight objects fail checks.
with protected(name) as (
 values ('profiles'),('providers'),('room_allocations'),('room_reservations'),
 ('exact_room_payment_obligations'),('agency_staff'),('audit_events'),('application_documents'),
 ('financial_transactions'),('commission_bands'),('reserve_terms'),('booking_check_ins'),
 ('cancellation_decisions')
), privileged(name) as (
 values ('configure_finances'),('request_cancellation'),('decide_cancellation'),
 ('confirm_booking_date'),('claim_payment_event'),('finish_payment_event'),
 ('begin_room_checkout_with_terms'),('reconcile_transaction'),('audit_centre'),
 ('allocate_exact_room_for_paid_booking')
), expected_policy(name, command) as (
 values ('landlords read own staged detail photos','SELECT'),
 ('landlords upload own staged detail photos','INSERT'),
 ('providers upload images to editable properties','INSERT'),
 ('providers delete images from editable properties','DELETE')
), policies as (
 select policyname, cmd from pg_policies where schemaname='storage' and tablename='objects'
), checks(check_name, ok) as (
 select 'Required extensions', count(*)=4 from pg_extension
 where extname in ('pgcrypto','btree_gist','pg_trgm','pg_cron')
 union all select 'Four active De Crown schedules', count(distinct jobname)=4 from cron.job
 where active and jobname in ('decrown-academic-sessions','decrown-hold-monitor','decrown-login-cleanup','decrown-due-prices')
 union all select 'Auth profile, confirmation notification and provider role triggers', count(*)=3
 from pg_trigger where tgenabled in ('O','A') and
 ((tgrelid='auth.users'::regclass and tgname in ('on_auth_user_created','confirmed_address'))
 or (tgrelid='public.providers'::regclass and tgname='providers_promote_profile'))
 union all select 'Expected Storage policies and object RLS',
 (select relrowsecurity from pg_class where oid='storage.objects'::regclass) and
 not exists (select name,command from expected_policy except select policyname,cmd from policies)
 union all select 'No additional Storage policies requiring review',
 not exists (select policyname,cmd from policies except select name,command from expected_policy)
 union all select 'Protected tables exist with RLS', bool_and(coalesce(c.relrowsecurity,false))
 from protected p left join pg_class c on c.oid=to_regclass('public.'||p.name)
 union all select 'Inventory tables without RLS deny client grants',
 not exists (select from pg_class where relnamespace='public'::regnamespace and relkind='r'
 and not relrowsecurity and (has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
 or has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')))
 union all select 'Privileged RPCs exist with server-only execution',
 bool_and(coalesce(has_function_privilege('service_role',p.oid,'EXECUTE')
 and not has_function_privilege('anon',p.oid,'EXECUTE')
 and not has_function_privilege('authenticated',p.oid,'EXECUTE'),false))
 from privileged r left join pg_proc p on p.pronamespace='public'::regnamespace and p.proname=r.name
 union all select 'No direct client writes to allocation or payment records',
 bool_and(not has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE,TRUNCATE')
 and not has_table_privilege('anon',oid,'INSERT,UPDATE,DELETE,TRUNCATE'))
 from pg_class where relnamespace='public'::regnamespace and relname in
 ('room_allocations','room_occupancy_slots','exact_room_payment_obligations','financial_transactions')
 union all select 'Active owner available',exists(select from public.agency_staff where role='owner' and status='active' and not must_reset)
 union all select 'Open academic session',exists(select from public.academic_sessions where status='open' and ends_on>current_date)
)
select check_name,ok from checks order by check_name;
