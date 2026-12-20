-- Drafts are append-only. No portal role can activate a policy or alter an existing quote.
create table public.agency_payment_terms (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers,
  commission_bps integer not null check(commission_bps between 0 and 10000),
  commission_base text not null check(commission_base in ('rent','subtotal')),
  service_fee_kobo bigint not null check(service_fee_kobo between 0 and 999999999999),
  bearer text not null check(bearer in ('account','subaccount')),
  created_at timestamptz not null default now(),
  unique(provider_id,id)
);
create trigger workspace_audit after insert on public.agency_payment_terms
for each row execute function private.capture_workspace_event();

-- Empty until settlement policy is approved outside the portal. Keys are mode-specific.
create table private.approved_split_terms (
  provider_id uuid primary key,
  terms_id uuid not null,
  mode text not null check(mode in ('test','live')),
  subaccount text not null check(subaccount ~ '^ACCT_[A-Za-z0-9]+$'),
  foreign key(provider_id,terms_id) references public.agency_payment_terms(provider_id,id)
);
revoke all on private.approved_split_terms from public,anon,authenticated,service_role;

alter table public.exact_room_payment_obligations
  add column terms_id uuid references public.agency_payment_terms,
  add column commission_kobo bigint,
  add column service_fee_kobo bigint,
  add column provider_share_kobo bigint;

create function private.snapshot_payment_terms() returns trigger language plpgsql security definer set search_path='' as $$
declare
  terms public.agency_payment_terms;
  base bigint;
begin
  select t.* into terms from public.room_reservations b
  join public.properties p on p.id=b.property_id
  join private.approved_split_terms a on a.provider_id=p.provider_id
  join public.agency_payment_terms t on t.id=a.terms_id
  where b.id=new.booking_id for share of a;
  if not found then return new; end if;
  base:=case when terms.commission_base='rent' then (new.fee_snapshot->0->>'amount_kobo')::bigint else new.amount_kobo end;
  new.terms_id:=terms.id;
  new.commission_kobo:=round(base::numeric*terms.commission_bps/10000);
  new.service_fee_kobo:=terms.service_fee_kobo;
  new.provider_share_kobo:=new.amount_kobo-new.commission_kobo;
  if new.provider_share_kobo is null or new.provider_share_kobo<=0 then raise exception 'Invalid provider share'; end if;
  if new.service_fee_kobo>0 then
    new.fee_snapshot:=new.fee_snapshot || jsonb_build_array(jsonb_build_object('label','Agency service fee','amount_kobo',new.service_fee_kobo));
    new.amount_kobo:=new.amount_kobo+new.service_fee_kobo;
  end if;
  return new;
end $$;
create trigger snapshot_terms before insert on public.exact_room_payment_obligations
for each row execute function private.snapshot_payment_terms();

-- Validate the destination inside the same transaction that starts the exact-room checkout.
create function public.begin_room_checkout_with_terms(
  p_booking_id uuid, p_student_id uuid, p_obligation_id uuid, p_reference text, p_mode text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  checkout jsonb;
  split jsonb;
  quote public.exact_room_payment_obligations;
begin
  checkout:=public.begin_exact_room_checkout(p_booking_id,p_student_id,p_obligation_id,p_reference,p_mode);
  if not (checkout->>'should_initialize')::boolean then return checkout; end if;
  select * into strict quote from public.exact_room_payment_obligations where id=p_obligation_id;
  if quote.terms_id is null then return checkout; end if;
  select jsonb_build_object('subaccount',a.subaccount,'bearer',t.bearer,
      'transaction_charge',quote.commission_kobo+quote.service_fee_kobo) into split
    from private.approved_split_terms a
    join public.agency_payment_terms t on a.terms_id=t.id
    join public.provider_payment_accounts pa on pa.provider_id=t.provider_id and pa.subaccount_code=a.subaccount
    join public.providers v on v.id=t.provider_id and v.verification_status='verified'
    join public.properties p on p.provider_id=v.id
    join public.room_reservations b on b.property_id=p.id
    where b.id=p_booking_id and t.id=quote.terms_id and a.mode=p_mode and pa.status='active' for share of a,pa,v;
  if split is null then raise exception 'Split destination requires review'; end if;
  return checkout || jsonb_build_object('split',split);
end $$;
revoke all on function public.begin_room_checkout_with_terms(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.begin_room_checkout_with_terms(uuid,uuid,uuid,text,text) to service_role;

-- Review and evidence only. No trigger here changes charges, occupancy, or allocation.
create table public.financial_cases (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.room_reservations,
  student_id uuid not null references public.profiles,
  kind text not null check(kind in ('cancellation','refund','reversal','chargeback')),
  reason text not null check(length(trim(reason)) between 5 and 1500),
  status text not null default 'open' check(status in ('open','reviewing','closed')),
  feedback text check(length(trim(feedback)) between 1 and 1000),
  event_key text unique,
  created_at timestamptz not null default now()
);
create unique index one_student_finance_request on public.financial_cases(booking_id,kind)
where status<>'closed' and event_key is null;
create function private.check_financial_case() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if not exists(select from public.room_reservations where id=new.booking_id and student_user_id=new.student_id) then
      raise exception 'Booking does not match student';
    end if;
    insert into public.agency_notifications(queue,summary,record_id) values('payments',new.kind||' review',new.id);
  elsif old.status='closed' or new.status not in ('reviewing','closed') or new.feedback is null then
    raise exception 'Invalid case decision';
  elsif new.event_key is null then
    insert into public.account_notifications(recipient,message) values(new.student_id,new.kind||' request / '||new.status||'. '||new.feedback);
  end if;
  return new;
end $$;
create trigger financial_case_check before insert or update on public.financial_cases
for each row execute function private.check_financial_case();
create trigger workspace_audit after insert or update on public.financial_cases
for each row execute function private.capture_workspace_event();

create table public.provider_ledger (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties,
  provider_id uuid not null references public.providers,
  kind text not null check(kind in ('settlement','reserve_credit','reserve_debit')),
  evidence_reference text not null unique check(length(trim(evidence_reference)) between 4 and 120),
  amount_kobo bigint not null check(amount_kobo between 1 and 999999999999),
  occurred_on date not null, created_at timestamptz not null default now()
);
create trigger workspace_audit after insert on public.provider_ledger
for each row execute function private.capture_workspace_event();
alter table public.provider_ledger enable row level security;
alter table public.financial_cases enable row level security;
alter table public.agency_payment_terms enable row level security;
revoke all on public.provider_ledger,public.financial_cases,public.agency_payment_terms from public,anon,authenticated,service_role;
grant select,insert on public.financial_cases,public.agency_payment_terms to service_role;
grant update(status,feedback) on public.financial_cases to service_role;
grant select on public.provider_ledger to service_role;

create view public.provider_commission_statement as
select t.provider_id,b.property_id,c.reference,c.verified_at,o.amount_kobo,o.commission_kobo,
 o.service_fee_kobo,o.provider_share_kobo,t.bearer
from public.exact_room_checkouts c join public.exact_room_payment_obligations o on o.id=c.obligation_id
join public.agency_payment_terms t on t.id=o.terms_id join public.room_reservations b on b.id=c.booking_id
where c.mode='live' and c.verified_at is not null and c.gateway_status='success';
create view public.provider_reserves as
select provider_id,property_id,sum(case when kind='reserve_credit' then amount_kobo else -amount_kobo end) balance_kobo
from public.provider_ledger where kind in ('reserve_credit','reserve_debit') group by provider_id,property_id;
revoke all on public.provider_commission_statement,public.provider_reserves from public,anon,authenticated;
grant select on public.provider_commission_statement,public.provider_reserves to service_role;

-- Event deliveries are evidence for reconciliation. Replays cannot create duplicate cases.
create function public.record_payment_exception(p_mode text,p_reference text,p_transaction bigint,p_event text,p_event_id text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  booking uuid;
  student uuid;
  category text;
  key text;
begin
  category:=case when p_event in ('charge.dispute.create','charge.dispute.remind','charge.dispute.resolve') then 'chargeback'
    when p_event in ('refund.pending','refund.processing','refund.processed','refund.failed','refund.needs-attention') then 'refund'
    when p_event='charge.reversed' then 'reversal' end;
  if category is null or nullif(p_event_id,'') is null or length(p_event_id)>120 then return false; end if;
  select b.id,b.student_user_id into booking,student from public.exact_room_checkouts c
  join public.room_reservations b on b.id=c.booking_id
  where c.mode=p_mode and (c.reference=p_reference or (p_reference is null and c.gateway_transaction_id=p_transaction));
  if not found then return false; end if;
  key:=p_mode||'/'||booking||'/'||p_event||'/'||p_event_id;
  perform pg_advisory_xact_lock(hashtextextended(key,0));
  if not exists(select from public.financial_cases where event_key=key) then
    insert into public.financial_cases(booking_id,student_id,kind,reason,event_key)
    values(booking,student,category,p_event||' / '||p_event_id,key);
  end if;
  return true;
end $$;
revoke all on function public.record_payment_exception(text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.record_payment_exception(text,text,bigint,text,text) to service_role;

-- Record externally confirmed entries. This function never initiates a transfer.
create function public.record_provider_entry(p_provider uuid,p_property uuid,p_kind text,p_amount bigint,p_reference text,p_date date)
returns uuid language plpgsql security definer set search_path='' as $$
declare entry_id uuid;
begin
  if not exists(select from public.agency_staff where email=private.agency_actor()
    and role in ('owner','finance') and status='active' and not must_reset)
    or p_date>(now() at time zone 'Africa/Lagos')::date then raise exception 'Invalid ledger entry'; end if;
  perform 1 from public.properties p join public.providers v on v.id=p.provider_id
    where p.id=p_property and v.id=p_provider and v.verification_status='verified'
    and v.provider_type in ('landlord','property_manager') for update of p;
  if not found then raise exception 'Check provider and property'; end if;
  if p_kind='reserve_debit' and coalesce((select balance_kobo from public.provider_reserves
      where property_id=p_property and provider_id=p_provider),0)<p_amount then
    raise exception 'Insufficient recorded reserve';
  end if;
  insert into public.provider_ledger(property_id,provider_id,kind,amount_kobo,evidence_reference,occurred_on)
    values(p_property,p_provider,p_kind,p_amount,trim(p_reference),p_date) returning id into entry_id;
  return entry_id;
end $$;
revoke all on function public.record_provider_entry(uuid,uuid,text,bigint,text,date) from public,anon,authenticated;
grant execute on function public.record_provider_entry(uuid,uuid,text,bigint,text,date) to service_role;
