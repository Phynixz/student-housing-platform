create function public.admin_overview_counts() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'providers',(select count(*) from public.providers where verification_status in ('pending','unverified')),
  'listings',(select count(*) from public.properties where publication_status='pending_review'),
  'published',(select count(*) from public.properties where publication_status='published'),
  'details',(select count(*) from public.property_detail_submissions where status='pending_review'),
  'reports',(select count(*) from public.reports where status in ('open','reviewing')),
  'support',(select count(*) from public.support_requests where status in ('open','in_progress')),
  'capacity',(select count(*) from public.property_rooms where capacity_verified_at is null),
  'rooms',(select count(*) from public.property_rooms),
  'sessions',(select count(*) from public.academic_sessions where status='open'),
  'applications',(select count(*) from public.accommodation_applications where status='submitted'),
  'inspections',(select count(*) from public.inspection_requests where status='requested'),
  'exceptions',(select count(*) from public.exact_room_checkouts c
      join public.room_reservations b on b.id=c.booking_id
      join public.tenant_booking_payment_attempts a on a.id=c.attempt_id
      where (c.verified_at is not null or a.status='succeeded' or b.status in ('paid_awaiting_allocation','reconciliation_required'))
        and not exists (select 1 from public.room_allocations l where l.booking_id=b.id
          and l.property_room_id=b.property_room_id and l.occupancy_slot_id=b.occupancy_slot_id and l.allocation_source='automatic'))
 )
$$;
revoke all on function public.admin_overview_counts() from public,anon,authenticated;
grant execute on function public.admin_overview_counts() to service_role;

create table private.staff_login_windows (
  account_hash text primary key,
  failures int not null default 0,
  expires_at timestamptz not null
);
revoke all on private.staff_login_windows from public,anon,authenticated;
create function public.record_staff_login(p_key text,p_valid boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare entry private.staff_login_windows;
begin
  if p_key !~ '^[a-f0-9]{64}$' or p_valid is null then return false; end if;
  insert into private.staff_login_windows(account_hash,expires_at) values(p_key,now()+interval '15 minutes')
    on conflict do nothing;
  select * into entry from private.staff_login_windows where account_hash=p_key for update;
  if entry.expires_at>now() and entry.failures>=5 then return false; end if;
  if p_valid then
    update private.staff_login_windows set failures=0,expires_at=now() where account_hash=p_key;
  else
    update private.staff_login_windows set
      failures=case when expires_at<=now() then 1 else failures+1 end,
      expires_at=case when expires_at<=now() or failures=4 then now()+interval '15 minutes' else expires_at end
    where account_hash=p_key;
  end if;
  return true;
end $$;
revoke all on function public.record_staff_login(text,boolean) from public,anon,authenticated;
grant execute on function public.record_staff_login(text,boolean) to service_role;
select cron.schedule('decrown-login-cleanup','12 * * * *','delete from private.staff_login_windows where expires_at<=now()');

-- Older installations already have this table.
create table if not exists public.provider_payment_accounts(
  provider_id uuid primary key references public.providers,
  processor text not null default 'paystack',
  subaccount_code text unique not null,
  status text not null check(status in ('pending','active','disabled')),
  created_by_admin_user_id uuid references auth.users,
  created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.provider_payment_accounts enable row level security;
alter table public.provider_payment_accounts add column if not exists updated_by_staff text;
grant select,insert,update on public.provider_payment_accounts to service_role;
drop trigger if exists workspace_audit on public.provider_payment_accounts;
create trigger workspace_audit after insert or update or delete on public.provider_payment_accounts
for each row execute function private.capture_workspace_event();
