create table public.agency_staff (
  id uuid primary key default gen_random_uuid(),
  email text unique not null check (email=lower(trim(email)) and length(email) between 3 and 254),
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  role text not null check(role in ('owner','manager','finance','support')),
  status text not null default 'active' check(status in ('active','disabled')),
  password_hash text not null,
  must_reset boolean not null default true,
  session_version uuid not null default gen_random_uuid(),
  invited_by text references public.agency_staff(email),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.agency_staff enable row level security;
revoke all on public.agency_staff from public,anon,authenticated,service_role;
grant select,insert on public.agency_staff to service_role;
grant update(role,status,password_hash,must_reset) on public.agency_staff to service_role;

create function private.guard_staff_access() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  actor text := private.agency_actor();
begin
  if tg_op='INSERT' and actor='bootstrap' and not new.must_reset and new.invited_by is null then
    return new;
  end if;
  if tg_op='UPDATE' then
    new.session_version := gen_random_uuid();
    new.updated_at := clock_timestamp();
    if actor=old.email then
      if old.status='active' and old.must_reset and not new.must_reset
        and new.password_hash<>old.password_hash and new.role=old.role and new.status=old.status then
        return new;
      end if;
      raise exception 'Cannot change own access';
    end if;
    if new.password_hash<>old.password_hash and not new.must_reset then
      raise exception 'Temporary password required';
    end if;
  elsif new.invited_by is distinct from actor or not new.must_reset then
    raise exception 'Invalid staff invitation';
  end if;
  -- Lock the acting owner so two concurrent changes cannot remove every owner.
  perform 1 from public.agency_staff where email=actor and role='owner'
    and status='active' and not must_reset for share;
  if not found then raise exception 'Active owner required'; end if;
  return new;
end $$;
create trigger guard_staff_access before insert or update on public.agency_staff
for each row execute function private.guard_staff_access();

create function private.audit_staff_access() returns trigger
language plpgsql security definer set search_path='' as $$
declare operation text;
begin
  operation := case
    when tg_op='INSERT' then case when new.must_reset then 'invited' else 'bootstrapped' end
    when old.status<>new.status then new.status
    when old.role<>new.role then 'role_changed'
    when new.must_reset then 'reset_required'
    else 'password_set' end;
  insert into public.audit_events(actor,action,entity,record_id,detail)
  values(private.agency_actor(),operation,'agency_staff',new.id,
    new.email || ' / ' || new.role || ' / ' || new.status);
  return new;
end $$;
create trigger audit_staff_access after insert or update on public.agency_staff
for each row execute function private.audit_staff_access();
