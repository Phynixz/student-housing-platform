-- Owner-only read model. Each event stays in its original append-only store.
create index audit_events_time on public.audit_events(created_at desc,id desc);
create index audit_events_entity_record on public.audit_events(record_id,entity);
create index payment_delivery_time on public.paystack_event_log(received_at desc,id desc);
create index payment_delivery_reference on public.paystack_event_log(reference);
create index audit_action_time on public.audit_events(action,created_at desc);

-- Scheduler output and commands may contain secrets. Select only known jobs and safe columns.
create function private.agency_job_runs() returns table(run_id bigint, job_name text, outcome text,
 started timestamptz, ended timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if to_regclass('cron.job_run_details') is not null and to_regclass('cron.job') is not null then
   return query execute $jobs$
     select r.runid::bigint,j.jobname::text,r.status::text,r.start_time,r.end_time
     from cron.job_run_details r join cron.job j on j.jobid=r.jobid
     where j.jobname in ('decrown-academic-sessions','decrown-hold-monitor','decrown-login-cleanup','decrown-due-prices')
       and r.start_time is not null
   $jobs$;
 end if;
end $$;

-- No copying of ledger rows into audit_events. IDs are namespaced for stable cross-source paging.
create view private.activity_stream as
with sources as (
 select 'a/'||a.id event_id,a.created_at,'audit' source,a.actor,a.actor_id,a.actor_name,a.actor_role,
   case when a.actor_id is not null or position('@' in a.actor)>0 then 'staff'
    when a.actor in ('service','system','bootstrap','paystack','scheduler') then 'system'
    when a.actor='anonymous' then 'anonymous' else 'account' end origin,
   a.action,a.entity,a.record_id,
   coalesce(a.result,case when a.detail like 'failure%' then 'failure' when a.detail='success' then 'success' else 'unknown' end) result,
   coalesce(a.property_id,b.property_id,s.property_id) property_id,
   coalesce(a.booking_id,c.booking_id,s.booking_id) booking_id,
   coalesce(a.transaction_id,s.id) transaction_id,
   coalesce(s.reference,c.reference,case when a.entity in ('payment_retries','paystack_webhook','payment_gateway') then a.record_id end) reference,
   a.previous_value,a.new_value,a.reason,a.detail,a.ip_address::text ip_address,a.device,a.session_tag,
   null::text state
 from public.audit_events a
 left join public.financial_transactions s on s.id=coalesce(a.transaction_id,
   case when a.entity='financial_transactions' and a.record_id ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then a.record_id::uuid end)
 left join public.exact_room_checkouts c on c.booking_id=coalesce(a.booking_id,s.booking_id,
   case when a.entity='exact_room_checkouts' and a.record_id ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   then (select booking_id from public.exact_room_checkouts where id=a.record_id::uuid) end)
 left join public.room_reservations b on b.id=coalesce(a.booking_id,c.booking_id,s.booking_id)
 union all
 select 'l/'||t.id,t.created_at,'ledger',coalesce(author.actor,'system'),author.actor_id,author.actor_name,author.actor_role,
   case when author.actor_id is not null then 'staff' when t.processor='statement' then 'unknown' else 'system' end,
   t.kind,'financial_transactions',t.id::text,
   case when t.status in ('failed','abandoned') then 'failure'
    when t.status in ('pending','uncertain','expected') then 'pending' else 'success' end,
   t.property_id,t.booking_id,t.id,t.reference,null,
   jsonb_strip_nulls(jsonb_build_object('recipient',t.recipient,'expected_kobo',t.expected_kobo,
    'actual_kobo',t.actual_kobo,'currency',t.currency,'mode',t.mode,'payment_method',t.payment_method,
    'processor',t.processor,'related_id',t.related_id,'evidence',t.evidence)),
   t.reason,null,null,null,null,t.status
 from public.financial_transactions t
 left join lateral (
   select a.actor,a.actor_id,a.actor_name,a.actor_role from public.audit_events a
   where t.processor='statement' and (
    (a.entity='financial_transactions' and a.record_id=t.id::text)
    or (a.entity='provider_ledger' and a.record_id=split_part(t.event_key,'/',2) and t.event_key like 'statement/%'))
   order by a.id desc limit 1
 ) author on true
 union all
 select 'w/'||w.id,w.received_at,'webhook','paystack',null,null,null,'system',w.event,'paystack_event_log',
   w.id::text,case when w.event in ('charge.failed','refund.failed') then 'failure' else 'success' end,
   b.property_id,c.booking_id,t.id,w.reference,null,
   jsonb_strip_nulls(jsonb_build_object('external_id',w.external_id,'mode',w.mode,'amount_kobo',w.amount_kobo,
   'currency',w.currency,'payload_digest',w.digest)),null,'Signature verified',null,null,null,'received'
 from public.paystack_event_log w
 left join public.exact_room_checkouts c on c.reference=w.reference and c.mode=w.mode
 left join public.room_reservations b on b.id=c.booking_id
 left join public.financial_transactions t on t.event_key='payment/'||w.reference||'/payment_initiated/'
 union all
 select 'j/'||run_id,started,'scheduler','scheduler',null,null,null,'system',job_name,'scheduled_jobs',run_id::text,
  case outcome when 'succeeded' then 'success' when 'failed' then 'failure' else 'pending' end,
  null,null,null,null,null,jsonb_build_object('started',started,'ended',ended),null,null,null,null,null,outcome
 from private.agency_job_runs()
), classified as (
 select s.*,
   case when source in ('ledger','webhook') or entity in ('payment_gateway','paystack_webhook','payment_retries',
     'provider_ledger','agency_payment_terms','financial_transactions','financial_cases','provider_payment_accounts',
     'financial_operation','reconcile_transaction','record_provider_entry','exact_room_checkouts',
     'tenant_booking_payment_attempts','agency_reserve_settings','exact_room_payment_obligations') then 'financial'
    when entity in ('staff_login','agency_staff','account_security','workspace','sessions') then 'security'
    when action in ('export','download','view') then 'data_access'
    when entity in ('room_reservations','room_allocations','portal_requests') then 'booking'
    when entity in ('academic_sessions','universities','platform_settings') then 'configuration'
    when entity in ('properties','property_rooms','room_types','property_fees','providers','verification_events',
      'property_detail_submissions','property_room_features') then 'property'
    else 'operations' end category,
   case when action in ('role_changed','disabled','reset_required','configure_paystack','band_created',
      'band_revised','draft_terms','adjustment','access_denied','suspended_login','booking_cancelled','suspended',
      'permission_changed','refund_approved','refund_executed') or state in ('difference','disputed','reversed')
      or (source='scheduler' and result='failure') then 'critical'
    when result='failure' or action in ('export','download','invited','password_set','settlement','reversal','chargeback')
      or state='uncertain' then 'warning' else 'info' end severity
 from sources s
)
select e.*, (category in ('security','data_access') or action in ('configure_paystack','adjustment','band_created',
 'band_revised','draft_terms','refund_approved','refund_executed','access_denied')) security_event
from classified e;

-- Resolve money details only for the selected page. A receipt never proves payout.
create function private.activity_payment(ref text, txn uuid, booking uuid)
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
   'commission_bps',terms.commission_bps,'fee_bearer',terms.bearer,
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

create function public.audit_centre(p_filters jsonb default '{}', p_limit integer default 40,
 p_cursor jsonb default null, p_summary boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 f jsonb:=coalesce(p_filters,'{}');
 area text:=coalesce(f->>'section','overview');
 response jsonb;
begin
 if auth.role() is distinct from 'service_role' or not exists(
   select from public.agency_staff where email=private.agency_actor() and status='active'
   and role='owner' and not must_reset) then raise exception 'Owner permission required' using errcode='42501'; end if;
 if area not in ('overview','staff','finance','security','system') or p_limit is null or p_limit not between 1 and 250
    then raise exception 'Invalid audit query'; end if;
 with matches as not materialized (
  select e.* from private.activity_stream e
  where case area when 'staff' then e.origin='staff' and e.source='audit'
    when 'finance' then e.category='financial'
    when 'security' then e.security_event
    when 'system' then e.origin='system'
    else true end
   and (not f?'from' or e.created_at >= (f->>'from')::date::timestamp at time zone 'Africa/Lagos')
   and (not f?'to' or e.created_at < ((f->>'to')::date+1)::timestamp at time zone 'Africa/Lagos')
   and (not f?'actor_id' or e.actor_id=(f->>'actor_id')::uuid)
   and (not f?'role' or e.actor_role=f->>'role')
   and (not f?'category' or e.category=f->>'category')
   and (not f?'action' or e.action=f->>'action')
   and (not f?'entity' or e.entity=f->>'entity')
   and (not f?'record' or e.record_id=f->>'record')
   and (not f?'reference' or e.reference=f->>'reference')
   and (not f?'transaction_id' or e.transaction_id=(f->>'transaction_id')::uuid or e.record_id=f->>'transaction_id')
   and (not f?'booking_id' or e.booking_id=(f->>'booking_id')::uuid)
   and (not f?'property_id' or e.property_id=(f->>'property_id')::uuid)
   and (not f?'result' or e.result=f->>'result')
   and (not f?'severity' or e.severity=f->>'severity')
   and (not f?'event' or e.event_id=f->>'event')
   and (not f?'q' or strpos(lower(concat_ws(' ',e.actor,e.actor_name,e.actor_role,e.entity,e.record_id,e.reference,
     e.booking_id,e.property_id,e.transaction_id,e.action,replace(e.action,'_',' '),e.state,e.reason,e.detail,
     e.new_value,e.previous_value,e.ip_address)),lower(f->>'q'))>0)
 ), summary_events as materialized (
   select event_id,created_at,source,origin,actor,actor_name,action,category,severity,result,entity,
    record_id,reference,security_event,state from matches where p_summary
 ), page as (
   select * from matches where not p_summary and
   (p_cursor is null or (created_at,event_id)<((p_cursor->>'at')::timestamptz,p_cursor->>'id'))
   order by created_at desc,event_id desc limit p_limit
 )
 select case when p_summary then (
  select jsonb_build_object('total',count(*),
   'staff',count(*) filter(where origin='staff' and source='audit'),
   'finance',count(*) filter(where category='financial'),
   'failed',count(*) filter(where security_event and result='failure'),
   'critical',count(*) filter(where severity='critical'),
   'frequent',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from (
      select action,count(*) volume from summary_events group by action order by volume desc,action limit 6) g),
   'recent',(select jsonb_object_agg(bucket,entries) from (
    select bucket,coalesce((select jsonb_agg(to_jsonb(r)) from (
      select * from summary_events where case bucket
       when 'staff' then origin='staff' and source='audit'
       when 'finance' then category='financial'
       when 'security' then security_event and severity<>'info'
       else severity='critical' end
      order by created_at desc,event_id desc limit 5) r),'[]') entries
    from unnest(array['staff','finance','security','critical']) bucket) recent))
   from summary_events)
 else (select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('payment',
    case when category='financial' and (reference is not null or transaction_id is not null)
       then private.activity_payment(reference,transaction_id,booking_id) end)
    order by created_at desc,event_id desc),'[]') from page p) end into response;
 return response;
end $$;
revoke all on private.activity_stream from public,anon,authenticated,service_role;
revoke all on function private.agency_job_runs(),private.activity_payment(text,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.audit_centre(jsonb,integer,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.audit_centre(jsonb,integer,jsonb,boolean) to service_role;

-- New terms follow the agency fee policy. Existing quotes and their historical bearers stay intact.
create function private.check_commission_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.agency_staff where email=private.agency_actor() and status='active'
   and role='owner' and not must_reset) then raise exception 'Only owners can draft commission terms'; end if;
 if new.bearer<>'account' then raise exception 'De Crown must absorb processor charges'; end if;
 return new;
end $$;
create trigger check_commission_owner before insert on public.agency_payment_terms
for each row execute function private.check_commission_owner();

-- Keep validation, financial evidence and business mutations outside the diagnostic
-- exception blocks. Only a failed audit insert can be recovered here. Never emit
-- a submitted value or database error payload in operator warnings.

create or replace function private.capture_workspace_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
  row_data jsonb := coalesce(to_jsonb(new),to_jsonb(old));
  key_value text := coalesce(row_data->>'id',row_data->>'request_id',row_data->>'provider_id',row_data->>'property_room_id',row_data->>'notification_id');
  state text := coalesce(row_data->>'status',row_data->>'publication_status',row_data->>'operational_status',row_data->>'verification_status',row_data->>'decision',row_data->>'gateway_status');
  queue_name text;
  title text;
  provider_user uuid;
begin
  -- These tables already emit the detailed audit_change event. Keep their notifications.
  if tg_table_name not in ('properties','providers','property_detail_submissions','room_reservations','maintenance_requests') then
    begin
      insert into public.audit_events(actor,action,entity,record_id,detail)
        values(private.agency_actor(),lower(tg_op),tg_table_name,key_value,coalesce(state,row_data->>'staff'));
    exception when others then
      raise warning 'Audit insert failed in private.capture_workspace_event (SQLSTATE %)', sqlstate;
    end;
  end if;
  if tg_op='DELETE' then return old; end if;
  if tg_table_name='inspection_requests' and tg_op='UPDATE' and (to_jsonb(old)->>'status') is distinct from state then
    select p.profile_id, 'Inspection at ' || a.name || ' on ' || (row_data->>'preferred_date') || ' is ' || state || '.'
      into provider_user,title from public.properties a join public.providers p on p.id=a.provider_id
      where a.id=(row_data->>'property_id')::uuid;
    insert into public.account_notifications(recipient,message)
      select distinct recipient,title from unnest(array[provider_user,(row_data->>'student_user_id')::uuid]) recipient where recipient is not null;
  end if;
  if tg_op='INSERT' then
    queue_name := case tg_table_name
      when 'inspection_requests' then 'inspections'
      when 'reports' then 'operations' when 'support_requests' then 'operations'
      when 'maintenance_requests' then 'operations'
      when 'support_messages' then case when row_data->>'sender'='customer' then 'operations' end
      when 'providers' then 'reviews' end;
  end if;
  if tg_table_name in ('properties','property_detail_submissions') and state='pending_review' and (to_jsonb(old)->>'status') is distinct from state and (to_jsonb(old)->>'publication_status') is distinct from state then queue_name:='reviews'; end if;
  if tg_table_name='accommodation_applications' and state='submitted' then queue_name:='applications'; end if;
  if tg_table_name='room_reservations' and state in ('reconciliation_required','payment_failed','expired') then queue_name:='payments'; end if;
  if queue_name is not null then
    insert into public.agency_notifications(queue,summary,record_id)
      values(queue_name,replace(tg_table_name,'_',' ') || coalesce(' / ' || replace(state,'_',' '),''),key_value);
  end if;
  return new;
end $$;

create or replace function public.disable_listing(p_id uuid,p_version timestamptz,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' or private.agency_actor()='service'
    or length(trim(coalesce(p_reason,''))) not between 1 and 1000 then raise exception 'Invalid archive request'; end if;
  perform set_config('app.archive_listing','on',true);
  update public.properties set publication_status='archived', published_at=null
    where id=p_id and publication_status='published' and updated_at=p_version;
  if not found then return false; end if;
  begin
    insert into public.audit_events(actor,action,entity,record_id,detail)
      values(private.agency_actor(),'archive','properties',p_id,trim(p_reason));
  exception when others then
    raise warning 'Audit insert failed in public.disable_listing (SQLSTATE %)', sqlstate;
  end;
  return true;
end $$;

create or replace function private.apply_due_pricing() returns void language plpgsql security definer set search_path='' as $$
declare
  proposal public.portal_requests;
  result text;
  today date := (clock_timestamp() at time zone 'Africa/Lagos')::date;
begin
  perform pg_advisory_xact_lock(20261220,9);
  for proposal in
    select p.* from public.portal_requests p
    where p.status='approved' and p.price_target is not null and p.effective_on<=today
      and not exists(select from public.price_applications a where a.request_id=p.id)
    order by p.effective_on,p.reviewed_at,p.id
  loop
    result:='unavailable';
    if exists(select from public.portal_requests other where other.status='approved'
        and other.kind=proposal.kind and other.price_target=proposal.price_target
        and other.effective_on<=today and (other.effective_on,other.reviewed_at,other.id)>
          (proposal.effective_on,proposal.reviewed_at,proposal.id)) then
      result:='superseded';
    elsif exists(select from public.properties p join public.providers v on v.id=p.provider_id
        where p.id=proposal.property_id and v.profile_id=proposal.requester for share of p,v) then
      if proposal.kind='rent' then
        update public.room_types set annual_rent=proposal.amount_naira
        where id=proposal.price_target and property_id=proposal.property_id and name=proposal.price_label;
      else
        update public.property_fees f set amount=proposal.amount_naira from public.room_types r
        where f.id=proposal.price_target and r.id=f.room_type_id and r.property_id=proposal.property_id
          and r.name || ' / ' || f.label=proposal.price_label;
      end if;
      if found then result:='applied'; end if;
    end if;
    insert into public.price_applications(request_id,outcome) values(proposal.id,result);
    begin
      insert into public.audit_events(actor,action,entity,record_id,detail)
        values('system','price_'||result,'portal_requests',proposal.id,proposal.price_label||' / NGN '||proposal.amount_naira);
    exception when others then
      raise warning 'Audit insert failed in private.apply_due_pricing (SQLSTATE %)', sqlstate;
    end;
    if result='unavailable' then
      insert into public.agency_notifications(queue,summary,record_id)
      values('properties','Price target changed. Review the proposal.',proposal.id);
    end if;
  end loop;
end $$;

create or replace function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 j jsonb:=coalesce(to_jsonb(new),to_jsonb(old));
 prev jsonb:=private.audit_fields(to_jsonb(old));
 action_name text:=lower(tg_op);
 prop uuid:=(j->>'property_id')::uuid;
 booking uuid:=(j->>'booking_id')::uuid;
begin
 if tg_table_name='properties' then prop:=(j->>'id')::uuid; end if;
 if tg_table_name='room_reservations' then booking:=(j->>'id')::uuid; end if;
 if tg_table_name='property_fees' then select property_id into prop from public.room_types where id=(j->>'room_type_id')::uuid; end if;
 if tg_table_name='agency_payment_terms' then
   perform private.require_finance();
   select private.audit_fields(to_jsonb(t)) into prev from public.agency_payment_terms t
   where provider_id=(j->>'provider_id')::uuid and id<>(j->>'id')::uuid
     and band_min_kobo is not distinct from (j->>'band_min_kobo')::bigint order by created_at desc,id desc limit 1;
   action_name:=case when j->>'band_min_kobo' is null then 'draft_terms' when prev is null then 'band_created' else 'band_revised' end;
 elsif tg_table_name='provider_payment_accounts' then
   perform private.require_finance();
   action_name:='configure_paystack';
 elsif tg_table_name='provider_ledger' then
   perform private.require_finance();
   if j->>'kind'='reserve_debit' then raise exception 'Reserve deductions disabled'; end if;
   action_name:=j->>'kind';
 elsif tg_table_name='financial_cases' then
   if j->>'kind'='refund' then raise exception 'Refund workflow disabled'; end if;
   if tg_op='UPDATE' then perform private.require_finance(); end if;
   action_name:=j->>'kind'||'_'||(j->>'status');
 elsif tg_table_name='verification_events' then action_name:=j->>'action';
 elsif tg_table_name='properties' and prev->>'publication_status' is distinct from j->>'publication_status' then
   action_name:='publication_'||(j->>'publication_status');
 elsif tg_table_name='room_reservations' and prev->>'status' is distinct from j->>'status' then
   action_name:='booking_'||(j->>'status');
 elsif tg_table_name='room_allocations' then action_name:='allocation_'||lower(tg_op);
 elsif tg_table_name='property_rooms' then action_name:='room_'||lower(tg_op);
 end if;
 begin
   insert into public.audit_events(actor,action,entity,record_id,previous_value,new_value,property_id,booking_id,reason)
   values(private.agency_actor(),action_name,tg_table_name,coalesce(j->>'id',j->>'provider_id',j->>'property_room_id'),
     prev,private.audit_fields(to_jsonb(new)),prop,booking,coalesce(j->>'status_reason',j->>'feedback',case when tg_table_name='verification_events' then j->>'notes' end));
 exception when others then
   raise warning 'Audit insert failed in private.audit_change (SQLSTATE %)', sqlstate;
 end;
 return null;
end $$;

create or replace function private.audit_staff_access() returns trigger language plpgsql security definer set search_path='' as $$
declare op text;
begin
 if private.agency_actor() not in ('bootstrap',new.email) and coalesce(length(private.action_reason()),0)<5 then
   raise exception 'Staff access explanation required';
 end if;
 op:=case when tg_op='INSERT' then case when new.must_reset then 'invited' else 'bootstrapped' end
    when old.status<>new.status then new.status when old.role<>new.role then 'role_changed'
    when new.must_reset then 'reset_required' else 'password_set' end;
 begin
   insert into public.audit_events(actor,action,entity,record_id,detail,previous_value,new_value)
   values(private.agency_actor(),op,'agency_staff',new.id,new.email,private.audit_fields(to_jsonb(old)),private.audit_fields(to_jsonb(new)));
 exception when others then
   raise warning 'Audit insert failed in private.audit_staff_access (SQLSTATE %)', sqlstate;
 end;
 return new;
end $$;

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
 begin
   insert into public.audit_events(actor,action,entity,record_id,property_id,booking_id,transaction_id,previous_value,new_value)
   values(private.agency_actor(),p_kind,'financial_transactions',entry,orig.property_id,orig.booking_id,orig.id,
     private.audit_fields(to_jsonb(orig)),jsonb_build_object('status',state,'actual_kobo',p_amount,'evidence',trim(p_evidence)));
 exception when others then
   raise warning 'Audit insert failed in public.reconcile_transaction (SQLSTATE %)', sqlstate;
 end;
 return entry;
end $$;
