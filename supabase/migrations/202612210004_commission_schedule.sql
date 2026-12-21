-- Monetary values are whole kobo. Each revision supersedes the prior version
-- for its logical band starting on a Lagos calendar date. No in-place edits.
create table public.commission_bands (
 revision bigint generated always as identity primary key,
 band_id uuid not null default gen_random_uuid(), effective_on date not null,
 min_kobo bigint not null check(min_kobo>=0), max_kobo bigint check(max_kobo>min_kobo),
 rate_bps integer not null check(rate_bps between 1 and 10000),
 enabled boolean not null default true, reason text not null, changed_by text not null,
 created_at timestamptz not null default now()
);
create index commission_revisions on public.commission_bands(band_id,effective_on desc,revision desc);
insert into public.commission_bands(effective_on,min_kobo,max_kobo,rate_bps,reason,changed_by)
select (now() at time zone 'Africa/Lagos')::date,lo*100,hi*100,bps,'Initial annual rent schedule','system'
from (values(0,100000,500),(100000,300000,700),(300000,500000,800),(500000,800000,1000),
 (800000,1000000,1200),(1000000,null,1500)) as rates(lo,hi,bps);

create table public.reserve_terms (
 revision bigint generated always as identity primary key, rate_bps integer not null check(rate_bps between 0 and 10000),
 terms text not null check(length(trim(terms)) between 5 and 1500), reason text not null,
 changed_by text not null,created_at timestamptz not null default now()
);
-- There is deliberately no activation column, payment trigger or reserve obligation.
insert into public.reserve_terms(rate_bps,terms,reason,changed_by) values
 (0,'Optional maintenance savings for agreed property repairs. No deductions or transfers are active.','Initial display terms','system');
alter table public.commission_bands enable row level security;
alter table public.reserve_terms enable row level security;
revoke all on public.commission_bands,public.reserve_terms from public,anon,authenticated,service_role;
grant select on public.commission_bands,public.reserve_terms to service_role;
create trigger immutable_history before update or delete on public.commission_bands for each row execute function private.immutable_history();
create trigger immutable_history before update or delete on public.reserve_terms for each row execute function private.immutable_history();

create function private.bands_on(day date) returns setof public.commission_bands
language sql stable security definer set search_path='' as $$
 select distinct on(band_id) * from public.commission_bands where effective_on<=day
 order by band_id,effective_on desc,revision desc
$$;
revoke all on function private.bands_on(date) from public,anon,authenticated,service_role;
create view public.current_commission_bands as
 select * from private.bands_on((now() at time zone 'Africa/Lagos')::date);
revoke all on public.current_commission_bands from public,anon,authenticated;
grant select on public.current_commission_bands to service_role;
grant execute on function private.bands_on(date) to service_role;

create function public.configure_finances(p_kind text,p_revision bigint,p_rate integer,
 p_effective date default null,p_min bigint default null,p_max bigint default null,p_enabled boolean default true,p_terms text default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare
 actor text:=private.agency_actor(); why text:=private.action_reason(); today date:=(now() at time zone 'Africa/Lagos')::date;
 prior public.commission_bands; saved public.commission_bands; reserve public.reserve_terms;
 before_data jsonb;after_data jsonb; target text; entity_name text;op text;version bigint; boundary date;
begin
 perform private.require_finance();
 if auth.role() is distinct from 'service_role' or not exists(select from public.agency_staff where email=actor and role='owner')
  then raise exception 'Owner required';end if;
 perform pg_advisory_xact_lock(748104201);
 if p_kind='reserve' then
   select * into strict reserve from public.reserve_terms order by revision desc limit 1;
   if p_revision is distinct from reserve.revision then raise exception 'Refresh the reserve terms'; end if;
   before_data:=to_jsonb(reserve);
   insert into public.reserve_terms(rate_bps,terms,reason,changed_by) values(p_rate,trim(p_terms),why,actor) returning * into reserve;
   version:=reserve.revision; after_data:=to_jsonb(reserve);target:=version::text;
   entity_name:='agency_reserve_settings';op:='reserve_terms_changed';
 elsif p_kind='band' then
   if p_effective is null or p_effective<today then raise exception 'Invalid effective date'; end if;
   if p_revision is not null then
     select * into strict prior from public.commission_bands where revision=p_revision;
     if exists(select from public.commission_bands where band_id=prior.band_id and revision>p_revision)
      then raise exception 'Refresh the band history'; end if;
     before_data:=to_jsonb(prior);
   end if;
   insert into public.commission_bands(band_id,effective_on,min_kobo,max_kobo,rate_bps,enabled,changed_by,reason)
    values(coalesce(prior.band_id,gen_random_uuid()),p_effective,p_min,p_max,p_rate,p_enabled,actor,why) returning * into saved;
   -- Check every future change point too, under the same writer lock.
   for boundary in select distinct effective_on from public.commission_bands where effective_on>=p_effective loop
     if exists(select from private.bands_on(boundary) a join private.bands_on(boundary) b on a.band_id<b.band_id
        and a.enabled and b.enabled and int8range(a.min_kobo,a.max_kobo,'[)') && int8range(b.min_kobo,b.max_kobo,'[)'))
       then raise exception 'Commission ranges overlap'; end if;
   end loop;
   after_data:=to_jsonb(saved);version:=saved.revision;target:=saved.band_id::text;entity_name:='agency_payment_terms';
   op:=case when not saved.enabled then 'band_disabled' when p_revision is null then 'band_created' else 'band_revised' end;
 else raise exception 'Invalid operation';end if;
 begin
  insert into public.audit_events(actor,entity,action,record_id,previous_value,new_value,reason)
    values(actor,entity_name,op,target,before_data,after_data,why);
 exception when others then raise warning 'Finance configuration audit unavailable (%)',sqlstate;
 end;
 return version;
end $$;
revoke all on function public.configure_finances(text,bigint,integer,date,bigint,bigint,boolean,text) from public,anon,authenticated;
grant execute on function public.configure_finances(text,bigint,integer,date,bigint,bigint,boolean,text) to service_role;

alter table public.exact_room_payment_obligations
 add column band_revision bigint references public.commission_bands(revision),
 add column commission_bps integer, add column quoted_provider_id uuid references public.providers(id);
alter table public.provider_payment_accounts add column if not exists checkout_mode text check(checkout_mode='test');
alter table public.exact_room_checkouts add column paid_at timestamptz;
create or replace function private.snapshot_payment_terms() returns trigger language plpgsql security definer set search_path='' as $$
declare rate public.commission_bands;rent bigint:=(new.fee_snapshot->0->>'amount_kobo')::bigint;
begin
 select * into rate from private.bands_on((now() at time zone 'Africa/Lagos')::date)
  where enabled and rent>=min_kobo and (max_kobo is null or rent<max_kobo);
 if not found or rent<=0 then raise exception 'No active commission band for this rent';end if;
 select p.provider_id into strict new.quoted_provider_id from public.room_reservations b join public.properties p on p.id=b.property_id where b.id=new.booking_id;
 new.band_revision:=rate.revision; new.commission_bps:=rate.rate_bps;
 new.terms_id:=null;
 -- commission_kobo represents the legacy deduction from landlord proceeds.
 new.commission_kobo:=0;
 new.provider_share_kobo:=new.amount_kobo;
 new.service_fee_kobo:=round(rent::numeric*rate.rate_bps/10000)::bigint;
 if new.service_fee_kobo<1 then raise exception 'Invalid service fee';end if;
 new.fee_snapshot:=new.fee_snapshot||jsonb_build_array(jsonb_build_object('label','De Crown Service Fee',
   'rate_bps',rate.rate_bps,'amount_kobo',new.service_fee_kobo));
 new.amount_kobo:=new.provider_share_kobo+new.service_fee_kobo;
 return new;
end $$;

create or replace function public.begin_room_checkout_with_terms(
 p_booking_id uuid,p_student_id uuid,p_obligation_id uuid,p_reference text,p_mode text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare checkout jsonb;q public.exact_room_payment_obligations;destination text;
begin
 if p_mode is distinct from 'test' then raise exception 'Live checkout disabled';end if;
 checkout:=public.begin_exact_room_checkout(p_booking_id,p_student_id,p_obligation_id,p_reference,p_mode);
 if not (checkout->>'should_initialize')::boolean then return checkout;end if;
 select * into strict q from public.exact_room_payment_obligations where id=p_obligation_id and booking_id=p_booking_id;
 if q.band_revision is null or q.service_fee_kobo<=0 or q.amount_kobo<>q.provider_share_kobo+q.service_fee_kobo
  then raise exception 'Legacy quote requires agency review';end if;
 select pa.subaccount_code into destination from public.provider_payment_accounts pa
 join public.providers v on v.id=pa.provider_id and v.verification_status='verified'
 join public.properties p on p.provider_id=v.id join public.room_reservations b on b.property_id=p.id
 where b.id=p_booking_id and pa.provider_id=q.quoted_provider_id and pa.status='active'
 and pa.processor='paystack' and pa.checkout_mode=p_mode and pa.subaccount_code ~ '^ACCT_[A-Za-z0-9]+$'
 for share of pa,v,p;
 if destination is null then raise exception 'Split destination requires review'; end if;
 return checkout||jsonb_build_object('split',jsonb_build_object('subaccount',destination,
    'bearer','account','transaction_charge',q.service_fee_kobo));
end $$;
-- Internal wrapper remains available to the security-definer owner only.
revoke execute on function public.begin_exact_room_checkout(uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;

create function public.record_paid_checkout(p_reference text,p_gateway_status text,p_transaction_id bigint,
 p_fee bigint,p_method text,p_paid_at timestamptz) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if p_gateway_status='success' and p_paid_at is not null then
  update public.exact_room_checkouts set paid_at=coalesce(paid_at,p_paid_at)
   where reference=p_reference and p_paid_at<=clock_timestamp()+interval '5 minutes';
 end if;
 return public.record_checkout_evidence(p_reference,p_gateway_status,p_transaction_id,p_fee,p_method);
end $$;
revoke all on function public.record_paid_checkout(text,text,bigint,bigint,text,timestamptz) from public,anon,authenticated;
grant execute on function public.record_paid_checkout(text,text,bigint,bigint,text,timestamptz) to service_role;

create or replace function private.capture_checkout(c public.exact_room_checkouts) returns void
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
 if q.terms_id is not null or q.band_revision is not null then
   perform private.payment_event(ref,b,'service_fee','quoted','agency',q.service_fee_kobo,null,null,'',c.created_at);
   if q.terms_id is not null then perform private.payment_event(ref,b,'commission','quoted','agency',q.commission_kobo,null,null,'',c.created_at); end if;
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

create or replace function private.activity_payment(ref text, txn uuid, booking uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with events as (
  select * from public.financial_transactions t
  where (ref is not null and t.reference=ref) or (ref is null and t.id=txn)
 ), amounts as (
  select max(expected_kobo) filter(where kind='rent') rent_kobo,
   max(expected_kobo) filter(where kind='property_fees') property_fees_kobo,
   max(expected_kobo) filter(where kind='service_fee') service_fee_kobo,
   max(expected_kobo) filter(where kind='commission') commission_kobo,
   max(expected_kobo) filter(where kind='payment_initiated') total_due_kobo,
   max(actual_kobo) filter(where kind='payment_verified') student_payment_kobo,
   max(actual_kobo) filter(where kind='processing_charge') paystack_charge_kobo,
   max(expected_kobo) filter(where kind='landlord_split') expected_landlord_kobo,
   max(expected_kobo) filter(where kind='agency_split') expected_agency_kobo,
   max(actual_kobo) filter(where kind='settlement' and recipient='landlord') landlord_settled_kobo,
   max(actual_kobo) filter(where kind='settlement' and recipient='agency') agency_settled_kobo
  from events
 )
 select to_jsonb(amounts)||jsonb_build_object(
   'student',coalesce(u.full_name,root.student_id::text),'student_id',root.student_id,
   'property',p.name,'landlord',v.display_name,'provider_id',root.provider_id,
   'commission_bps',coalesce(o.commission_bps,terms.commission_bps),'fee_bearer',case when o.band_revision is not null then 'account' else terms.bearer end,
   'payment_status',coalesce((select status from events where status in ('reversed','refunded','disputed')
      order by created_at desc,id desc limit 1),
    (select current_status from public.transaction_register where id=root.id and kind='payment_initiated')),
   'reconciliation_status',(select status from events where kind in ('review','adjustment','settlement')
      order by created_at desc,id desc limit 1),
   'landlord_settlement_status',(select status from events where kind='settlement' and recipient='landlord'),
   'agency_settlement_status',(select status from events where kind='settlement' and recipient='agency'),
   'payment_id',root.id)
 from amounts cross join lateral (select * from events order by (kind='payment_initiated') desc,created_at limit 1) root
 left join public.profiles u on u.id=root.student_id
 left join public.properties p on p.id=root.property_id
 left join public.providers v on v.id=root.provider_id
 left join public.exact_room_checkouts c on c.reference=ref and c.booking_id=booking
 left join public.exact_room_payment_obligations o on o.id=c.obligation_id
 left join public.agency_payment_terms terms on terms.id=o.terms_id
$$;

create or replace function public.reconcile_transaction(p_original uuid,p_kind text,p_amount bigint,p_evidence text)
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
   if orig.kind not in ('agency_split','landlord_split') or coalesce(orig.mode,'') not in ('live','test') or p_amount<0 or
      not exists(select from public.financial_transactions where reference=orig.reference and kind='payment_verified' and mode=orig.mode) then
     raise exception 'Verified payment and expected split required';
   end if;
   select c.processing_fee_kobo,case when q.band_revision is not null then 'account' else t.bearer end into charge,payer
   from public.exact_room_checkouts c join public.exact_room_payment_obligations q on q.id=c.obligation_id
   left join public.agency_payment_terms t on t.id=q.terms_id where c.reference=orig.reference and c.split_instructed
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
 if p_kind='settlement' and orig.mode='live' and orig.recipient='landlord' and p_amount>0 then
   insert into public.provider_ledger(provider_id,property_id,kind,amount_kobo,evidence_reference,occurred_on,transaction_id)
   values(orig.provider_id,orig.property_id,'settlement',p_amount,trim(p_evidence),(now() at time zone 'Africa/Lagos')::date,entry);
 end if;
 begin
   insert into public.audit_events(actor,action,entity,record_id,property_id,booking_id,transaction_id,previous_value,new_value)
   values(private.agency_actor(),p_kind,'financial_transactions',entry,orig.property_id,orig.booking_id,orig.id,
     private.audit_fields(to_jsonb(orig)),jsonb_build_object('status',state,'actual_kobo',p_amount,'evidence',trim(p_evidence)));
 exception when others then
   raise warning 'Audit insert failed in public.reconcile_transaction (SQLSTATE %)', sqlstate;
 end;
 return entry;
end $$;
