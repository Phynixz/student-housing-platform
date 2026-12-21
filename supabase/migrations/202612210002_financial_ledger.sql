create table public.financial_transactions (
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique,
 reference text, booking_id uuid, student_id uuid, property_id uuid, provider_id uuid,
 kind text not null, status text not null, recipient text not null,
 expected_kobo bigint, actual_kobo bigint, currency text not null default 'NGN',
 processor text not null default 'paystack', payment_method text, mode text,
 related_id uuid references public.financial_transactions,
 evidence text, reason text, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.financial_transactions enable row level security;
revoke all on public.financial_transactions from public,anon,authenticated,service_role;
grant select on public.financial_transactions to service_role;
create trigger immutable_history before update or delete on public.financial_transactions
for each row execute function private.immutable_history();
create index financial_time on public.financial_transactions(created_at desc,id desc);
create index financial_reference on public.financial_transactions(reference);
create index financial_booking on public.financial_transactions(booking_id);
create index financial_property on public.financial_transactions(property_id,provider_id);
create index financial_related on public.financial_transactions(related_id);
create unique index financial_evidence on public.financial_transactions(evidence,recipient)
 where evidence is not null and kind in ('settlement','adjustment');
create unique index one_settlement_per_split on public.financial_transactions(related_id) where kind='settlement';

alter table public.exact_room_checkouts add column processing_fee_kobo bigint check(processing_fee_kobo>=0),
 add column payment_method text, add column split_instructed boolean not null default false;
grant update(split_instructed) on public.exact_room_checkouts to service_role;

create function private.payment_event(ref text, booking uuid, event text, state text, party text,
 expected bigint, actual bigint, explanation text default null, suffix text default '', at_time timestamptz default now())
returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,
 kind,status,recipient,expected_kobo,actual_kobo,reason,mode,payment_method,related_id,created_at,updated_at)
 select 'payment/'||ref||'/'||event||'/'||suffix,ref,b.id,b.student_user_id,b.property_id,p.provider_id,
 event,state,party,expected,actual,explanation,c.mode,c.payment_method,
 (select id from public.financial_transactions where event_key='payment/'||ref||'/payment_initiated/'),at_time,at_time
 from public.room_reservations b join public.properties p on p.id=b.property_id
 left join public.exact_room_checkouts c on c.reference=ref
 where b.id=booking on conflict(event_key) do nothing;
end $$;

create function private.capture_checkout(c public.exact_room_checkouts) returns void
language plpgsql security definer set search_path='' as $$
declare
 q public.exact_room_payment_obligations;
 rent bigint;
 fees bigint;
 paid timestamptz:=c.verified_at;
 ref text:=c.reference;
 b uuid:=c.booking_id;
begin
 select * into strict q from public.exact_room_payment_obligations where id=c.obligation_id;
 rent:=(q.fee_snapshot->0->>'amount_kobo')::bigint;
 fees:=q.amount_kobo-rent-coalesce(q.service_fee_kobo,0);
 perform private.payment_event(ref,b,'payment_initiated','pending','student',q.amount_kobo,null,null,'',c.created_at);
 perform private.payment_event(ref,b,'rent','quoted','landlord',rent,null,null,'',c.created_at);
 if fees>0 then perform private.payment_event(ref,b,'property_fees','quoted','landlord',fees,null,null,'',c.created_at); end if;
 if q.terms_id is not null then
   perform private.payment_event(ref,b,'service_fee','quoted','agency',q.service_fee_kobo,null,null,'',c.created_at);
   perform private.payment_event(ref,b,'commission','quoted','agency',q.commission_kobo,null,null,'',c.created_at);
   perform private.payment_event(ref,b,'landlord_split','expected','landlord',q.provider_share_kobo,null,null,'',c.created_at);
   perform private.payment_event(ref,b,'agency_split','expected','agency',q.commission_kobo+q.service_fee_kobo,null,null,'',c.created_at);
   if c.split_instructed and c.initialization_status='ready' then
     perform private.payment_event(ref,b,'split_instructed','instructed','paystack',q.amount_kobo,null,null,'',c.updated_at);
   end if;
 end if;
 if c.initialization_status='uncertain' then
   perform private.payment_event(ref,b,'initialization','uncertain','student',q.amount_kobo,null,'Checkout initialization inconclusive');
 end if;
 if paid is not null and c.gateway_status='success' then
   perform private.payment_event(ref,b,'payment_verified','verified','student',q.amount_kobo,q.amount_kobo,null,'',paid);
   if c.processing_fee_kobo is not null then
     perform private.payment_event(ref,b,'processing_charge','verified','paystack',null,c.processing_fee_kobo,null,'',paid);
   end if;
 elsif c.gateway_status is not null then
   perform private.payment_event(ref,b,'gateway_status',c.gateway_status,'student',q.amount_kobo,null,
     'Gateway reported '||c.gateway_status,c.gateway_status,c.updated_at);
 end if;
end $$;
create function private.checkout_event() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.capture_checkout(new); return new; end $$;
create trigger checkout_event after insert or update on public.exact_room_checkouts for each row execute function private.checkout_event();

create function private.capture_attempt(a public.tenant_booking_payment_attempts) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.exact_room_checkouts where reference=a.provider_reference) then
   perform private.payment_event(a.provider_reference,a.booking_id,'payment_initiated','pending','student',
     (select amount_kobo from public.exact_room_payment_obligations where booking_id=a.booking_id),null,null,'',a.created_at);
 end if;
 if a.status<>'pending' then
   perform private.payment_event(a.provider_reference,a.booking_id,'attempt',a.status,'student',null,null,a.status_reason,a.status,a.updated_at);
 end if;
end $$;
create function private.attempt_event() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.capture_attempt(new);return new;end $$;
-- Defer until the checkout and its attempt have both been inserted.
create constraint trigger attempt_event after insert or update on public.tenant_booking_payment_attempts
deferrable initially deferred for each row execute function private.attempt_event();

create function public.record_checkout_evidence(p_reference text,p_gateway_status text,p_transaction_id bigint,
 p_fee bigint,p_method text) returns uuid language plpgsql security definer set search_path='' as $$
declare booking uuid;
begin
 update public.exact_room_checkouts set processing_fee_kobo=coalesce(processing_fee_kobo,p_fee),
   payment_method=coalesce(payment_method,left(p_method,40))
 where reference=p_reference and p_gateway_status='success';
 booking:=public.record_exact_room_checkout_verification(p_reference,p_gateway_status,p_transaction_id);
 return booking;
end $$;
revoke all on function public.record_checkout_evidence(text,text,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.record_checkout_evidence(text,text,bigint,bigint,text) to service_role;

-- Optional pre-exact-room payments have no booking ID. Retain only existing evidence.
create function private.legacy_payment(j jsonb) returns void language plpgsql security definer set search_path='' as $$
declare ref text:=j->>'reference'; state text:=j->>'status'; root uuid;
begin
 insert into public.financial_transactions(event_key,reference,student_id,property_id,provider_id,kind,status,recipient,
 expected_kobo,currency,created_at,updated_at)
 values('legacy/'||ref,ref,(j->>'student_user_id')::uuid,(j->>'property_id')::uuid,(j->>'provider_id')::uuid,
 'payment_initiated','pending','student',(j->>'amount_kobo')::bigint,j->>'currency',(j->>'created_at')::timestamptz,(j->>'created_at')::timestamptz)
 on conflict(event_key) do nothing;
 select id into root from public.financial_transactions where event_key='legacy/'||ref;
 if state not in ('pending','initialized') then
   insert into public.financial_transactions(event_key,reference,student_id,property_id,provider_id,kind,status,recipient,
   expected_kobo,actual_kobo,currency,payment_method,related_id,created_at,updated_at)
   select event_key||'/'||state,ref,student_id,property_id,provider_id,
    case when state='paid' then 'payment_verified' else 'legacy_status' end,state,'student',expected_kobo,
    case when state='paid' then expected_kobo end,currency,j->>'channel',root,
    coalesce((j->>'updated_at')::timestamptz,now()),coalesce((j->>'updated_at')::timestamptz,now())
   from public.financial_transactions where id=root on conflict(event_key) do nothing;
 end if;
end $$;
create function private.legacy_event() returns trigger language plpgsql security definer set search_path='' as $$
begin perform private.legacy_payment(to_jsonb(new));return new;end $$;


create function private.case_event() returns trigger language plpgsql security definer set search_path='' as $$
declare ref text;
begin
 select reference into ref from public.exact_room_checkouts where booking_id=new.booking_id;
 if ref is not null and new.kind in ('chargeback','reversal') then
  perform private.payment_event(ref,new.booking_id,new.kind,case when new.kind='chargeback' then 'disputed' else 'reversed' end,
    'paystack',null,null,new.reason,new.id::text);
 end if;
 return new;
end $$;
create trigger case_event after insert on public.financial_cases for each row execute function private.case_event();

-- Backfill observed state only. No fabricated settlement or fee values.
do $$
declare c public.exact_room_checkouts; a public.tenant_booking_payment_attempts; j jsonb;
begin
 for c in select * from public.exact_room_checkouts loop perform private.capture_checkout(c); end loop;
 for a in select * from public.tenant_booking_payment_attempts loop perform private.capture_attempt(a); end loop;
 if to_regclass('public.accommodation_payments') is not null then
   execute 'create trigger legacy_event after insert or update on public.accommodation_payments for each row execute function private.legacy_event()';
   for j in execute 'select to_jsonb(p) from public.accommodation_payments p' loop perform private.legacy_payment(j);end loop;
 end if;
end $$;
insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,kind,status,recipient,reason,related_id,created_at,updated_at)
 select 'case/'||f.id,c.reference,f.booking_id,f.student_id,b.property_id,p.provider_id,f.kind,f.status,'paystack',
 'Historical case',t.id,f.created_at,f.created_at from public.financial_cases f
 join public.room_reservations b on b.id=f.booking_id join public.properties p on p.id=b.property_id
 left join public.exact_room_checkouts c on c.booking_id=b.id
 left join public.financial_transactions t on t.reference=c.reference and t.kind='payment_initiated'
 where f.kind in ('chargeback','reversal','refund');

-- Settlement evidence and corrections append a linked event. No operation sends money.
alter table public.provider_ledger add column transaction_id uuid references public.financial_transactions;
create function private.provider_entry() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.transaction_id is null then
  insert into public.financial_transactions(event_key,property_id,provider_id,kind,status,recipient,actual_kobo,
   processor,evidence,reason,created_at,updated_at)
  values('statement/'||new.id,new.property_id,new.provider_id,new.kind,'recorded','landlord',new.amount_kobo,
    'statement',new.evidence_reference,private.action_reason(),new.created_at,new.created_at);
 end if;
 return new;
end $$;
create trigger statement_entry after insert on public.provider_ledger for each row execute function private.provider_entry();
create trigger immutable_history before update or delete on public.provider_ledger for each row execute function private.immutable_history();
insert into public.financial_transactions(event_key,property_id,provider_id,kind,status,recipient,actual_kobo,
 processor,evidence,created_at,updated_at)
select 'statement/'||id,property_id,provider_id,kind,'recorded','landlord',amount_kobo,'statement',
 evidence_reference,created_at,created_at from public.provider_ledger;

create function public.reconcile_transaction(p_original uuid,p_kind text,p_amount bigint,p_evidence text)
returns uuid language plpgsql security definer set search_path='' as $$
declare orig public.financial_transactions; entry uuid; explanation text:=private.action_reason(); state text; charge bigint; payer text;
begin
 perform private.require_finance();
 select * into strict orig from public.financial_transactions where id=p_original;
 if p_kind not in ('settlement','adjustment','review') or length(trim(p_evidence)) not between 4 and 120
    or p_evidence is null or (p_kind<>'review' and (p_amount is null or abs(p_amount)>9007199254740991)) then
   raise exception 'Invalid reconciliation';
 end if;
 if orig.kind like 'refund%' or orig.status='refunded' or orig.kind like 'reserve%' then raise exception 'Workflow disabled'; end if;
 if p_kind='settlement' then
   if orig.kind not in ('agency_split','landlord_split') or orig.mode is distinct from 'live' or p_amount<0 or
      not exists(select from public.financial_transactions where reference=orig.reference and kind='payment_verified' and mode='live') then
     raise exception 'Verified live payment and expected split required';
   end if;
   select c.processing_fee_kobo,t.bearer into charge,payer
   from public.exact_room_checkouts c join public.exact_room_payment_obligations q on q.id=c.obligation_id
   join public.agency_payment_terms t on t.id=q.terms_id where c.reference=orig.reference and c.split_instructed
   and exists(select from public.financial_transactions where reference=orig.reference and kind='split_instructed');
   if not found then raise exception 'Split instruction evidence required'; end if;
   if (payer='account' and orig.recipient='agency') or (payer='subaccount' and orig.recipient='landlord') then
     if charge is null then raise exception 'Processing fee evidence required'; end if;
     orig.expected_kobo:=orig.expected_kobo-charge;
   end if;
   state:=case when p_amount=orig.expected_kobo then 'confirmed' else 'difference' end;
 elsif p_kind='adjustment' then
   if orig.actual_kobo is null or p_amount=0 then raise exception 'Adjustment requires a recorded amount'; end if;
   state:='adjusted';
 else state:='reviewed'; p_amount:=null; end if;
 insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,
  kind,status,recipient,expected_kobo,actual_kobo,processor,mode,related_id,evidence,reason)
 values(case when p_kind='settlement' then 'settlement/'||orig.id else p_kind||'/'||orig.id||'/'||lower(trim(p_evidence)) end,
  orig.reference,orig.booking_id,orig.student_id,orig.property_id,orig.provider_id,p_kind,state,orig.recipient,
  case when p_kind='settlement' then orig.expected_kobo end,p_amount,'statement',orig.mode,orig.id,trim(p_evidence),explanation)
 returning id into entry;
 if p_kind='settlement' and orig.recipient='landlord' and p_amount>0 then
   insert into public.provider_ledger(provider_id,property_id,kind,amount_kobo,evidence_reference,occurred_on,transaction_id)
   values(orig.provider_id,orig.property_id,'settlement',p_amount,trim(p_evidence),(now() at time zone 'Africa/Lagos')::date,entry);
 end if;
 insert into public.audit_events(actor,action,entity,record_id,property_id,booking_id,transaction_id,previous_value,new_value)
 values(private.agency_actor(),p_kind,'financial_transactions',entry,orig.property_id,orig.booking_id,orig.id,
   private.audit_fields(to_jsonb(orig)),jsonb_build_object('status',state,'actual_kobo',p_amount,'evidence',trim(p_evidence)));
 return entry;
end $$;
revoke all on function public.reconcile_transaction(uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.reconcile_transaction(uuid,text,bigint,text) to service_role;

-- Keep verified, redacted webhook evidence separately from the mutable retry lease.
create table public.paystack_event_log (
 id bigint generated always as identity primary key, digest text unique not null,
 mode text not null,event text not null,external_id text,reference text,
 amount_kobo bigint,currency text,received_at timestamptz not null default now()
);
alter table public.paystack_event_log enable row level security;
revoke all on public.paystack_event_log from public,anon,authenticated,service_role;
grant select on public.paystack_event_log to service_role;
create trigger immutable_history before update or delete on public.paystack_event_log for each row execute function private.immutable_history();
create table private.webhook_processing(
 identity_key text primary key, lease uuid, expires_at timestamptz, processed_at timestamptz
);
revoke all on private.webhook_processing from public,anon,authenticated,service_role;
create function public.claim_payment_event(p_key text,p_digest text,p_mode text,p_event text,p_external_id text,p_reference text,
 p_amount bigint,p_currency text,p_lease uuid) returns text language plpgsql security definer set search_path='' as $$
begin
 if p_key !~ '^[0-9a-f]{64}$' or p_digest !~ '^[0-9a-f]{64}$' or p_mode not in ('legacy','test','live')
    or p_lease is null then raise exception 'Invalid delivery'; end if;
 insert into public.paystack_event_log(digest,mode,event,external_id,reference,amount_kobo,currency)
 values(p_digest,p_mode,left(p_event,100),left(p_external_id,120),left(p_reference,200),p_amount,left(p_currency,3))
 on conflict(digest) do nothing;
 insert into private.webhook_processing as w(identity_key,lease,expires_at) values(p_key,p_lease,now()+interval '2 minutes')
 on conflict(identity_key) do update set lease=excluded.lease, expires_at=excluded.expires_at
 where w.processed_at is null and w.expires_at<=now();
 if found then return 'claimed';end if;
 if exists(select from private.webhook_processing where identity_key=p_key and processed_at is not null) then return 'done';end if;
 return 'busy';
end $$;
create function public.finish_payment_event(p_key text,p_lease uuid,p_ok boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update private.webhook_processing set processed_at=case when p_ok then now() end,expires_at=now(),lease=null
 where identity_key=p_key and lease=p_lease and processed_at is null;
 return found;
end $$;
revoke all on function public.claim_payment_event(text,text,text,text,text,text,bigint,text,uuid),public.finish_payment_event(text,uuid,boolean)
 from public,anon,authenticated;
grant execute on function public.claim_payment_event(text,text,text,text,text,text,bigint,text,uuid),public.finish_payment_event(text,uuid,boolean) to service_role;
revoke all on function private.payment_event(text,uuid,text,text,text,bigint,bigint,text,text,timestamptz),
 private.capture_checkout(public.exact_room_checkouts),private.capture_attempt(public.tenant_booking_payment_attempts),
 private.legacy_payment(jsonb) from public,anon,authenticated,service_role;

-- Staff-only projection keeps descriptive names out of immutable accounting evidence.
create view public.transaction_register as
select t.*,case
 when t.kind='payment_initiated' and exists(select from public.financial_transactions e where e.reference=t.reference and e.status in ('reversed','refunded')) then
  (select e.status from public.financial_transactions e where e.reference=t.reference and e.status in ('reversed','refunded') order by e.created_at desc,e.id desc limit 1)
 when t.kind='payment_initiated' and exists(select from public.financial_transactions e where e.reference=t.reference and e.kind='payment_verified') then 'verified'
 when t.kind='payment_initiated' and exists(select from public.financial_transactions e where e.reference=t.reference and e.status in ('failed','abandoned')) then 'failed'
 when t.status='expected' then coalesce((select e.status from public.financial_transactions e where e.related_id=t.id and e.kind='settlement'),t.status)
 else t.status end current_status,p.name property_name,v.display_name provider_name,
 concat_ws(' ',t.reference,t.id,t.booking_id,t.student_id,t.property_id,t.provider_id,t.evidence,t.reason,
 t.kind,t.status,t.recipient,t.mode,p.name,v.display_name) search_text,
 case when t.actual_kobo is not null and t.expected_kobo is not null then t.actual_kobo-t.expected_kobo end difference_kobo
from public.financial_transactions t left join public.properties p on p.id=t.property_id
left join public.providers v on v.id=t.provider_id;
revoke all on public.transaction_register from public,anon,authenticated;
grant select on public.transaction_register to service_role;
