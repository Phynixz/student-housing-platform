-- Sales bands are draft-only. A bounded band cannot be activated through the flat-rate approval path.
alter table public.agency_payment_terms add column band_min_kobo bigint, add column band_max_kobo bigint,
 add constraint commission_band check ((band_min_kobo is null and band_max_kobo is null) or
   (band_min_kobo is not null and band_max_kobo is not null and band_min_kobo>=0 and band_max_kobo>band_min_kobo));
create function private.protect_bands() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.agency_payment_terms where id=new.terms_id and band_min_kobo is not null) then
   raise exception 'Commission bands are draft only';
 end if;
 return new;
end $$;
create trigger protect_bands before insert or update on private.approved_split_terms for each row execute function private.protect_bands();

-- Preserve old audit records. Never infer a historical role from today's staff directory.
alter table public.audit_events
 add column actor_id uuid, add column actor_name text, add column actor_role text,
 add column result text check (result in ('success','failure')),
 add column previous_value jsonb, add column new_value jsonb, add column reason text,
 add column property_id uuid, add column booking_id uuid, add column transaction_id uuid,
 add column ip_address inet, add column device text, add column session_tag text;
create index audit_actor_time on public.audit_events(actor_id,created_at desc);
create index audit_property on public.audit_events(property_id,id desc);
create index audit_booking on public.audit_events(booking_id,id desc);
create index audit_transaction on public.audit_events(transaction_id,id desc);
revoke update,delete,truncate on public.audit_events from public,anon,authenticated,service_role;
create function private.immutable_history() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'History is append-only'; end $$;
create trigger immutable_history before update or delete on public.audit_events
for each row execute function private.immutable_history();

create function private.staff_metadata() returns jsonb language sql stable set search_path='' as $$
 select case when auth.role()='service_role' then
   coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb)
 else '{}'::jsonb end
$$;
create function private.action_reason() returns text language sql stable set search_path='' as $$
 select nullif(trim(left(convert_from(decode(private.staff_metadata()->>'x-agency-reason','base64'),'UTF8'),500)),'')
$$;

create function private.attribute_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
 h jsonb:=private.staff_metadata();
 staff public.agency_staff;
begin
 if h?'x-agency-actor' then new.actor:=private.agency_actor(); end if;
 select * into staff from public.agency_staff where email=new.actor;
 new.actor_id:=staff.id;
 new.actor_role:=staff.role;
 new.actor_name:=staff.full_name;
 new.result:=coalesce(new.result,case when new.action in ('failed','verification_error') then 'failure' else 'success' end);
 new.reason:=coalesce(private.action_reason(),new.reason);
 new.device:=left(h->>'x-agency-device',80);
 new.ip_address:=(h->>'x-agency-ip')::inet;
 new.session_tag:=left(h->>'x-agency-session',32);
 if new.record_id ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   if new.entity='properties' then new.property_id:=new.record_id::uuid; end if;
   if new.entity='room_reservations' then new.booking_id:=new.record_id::uuid; end if;
   if new.entity in ('reconcile_transaction','financial_transactions') and new.transaction_id is null then
     new.transaction_id:=new.record_id::uuid;
   end if;
 end if;
 if new.entity='payment_retries' then
   select b.id,b.property_id into new.booking_id,new.property_id from public.exact_room_checkouts c
     join public.room_reservations b on b.id=c.booking_id where c.reference=new.record_id;
 end if;
 if new.booking_id is not null and new.property_id is null then
   select property_id into new.property_id from public.room_reservations where id=new.booking_id;
 end if;
 return new;
end $$;
create trigger attribute_event before insert on public.audit_events for each row execute function private.attribute_event();

-- Only allowlisted operational fields are recorded. Excludes credentials, payment URLs and document bodies.
create function private.audit_fields(j jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_object_agg(k,v) from jsonb_each(j) e(k,v)
 where k=any(array['id','email','full_name','role','status','must_reset','invited_by','provider_id','property_id',
 'booking_id','property_room_id','room_type_id','occupancy_slot_id','room_code','operational_status','max_occupancy',
 'feature_key','allocation_source','publication_status','verification_status','annual_rent','amount','amount_kobo','commission_bps',
 'commission_base','band_min_kobo','band_max_kobo','bearer','service_fee_kobo','processor','subaccount_code','kind','decision','reference','mode',
 'gateway_status','initialization_status','preferred_date','approved_cost_naira','assigned_to','staff','name','label',
 'summary','starts_on','ends_on','price_target','amount_naira','effective_on','recipient','actual_kobo','expected_kobo'])
$$;
create function private.require_finance() returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.agency_staff where email=private.agency_actor() and status='active'
    and not must_reset and role in ('owner','finance') for share;
 if not found then raise exception 'Finance permission required'; end if;
 if coalesce(length(private.action_reason()),0)<5 then raise exception 'Explanation required'; end if;
end $$;

-- On clean installs the review guard function exists without a trigger. Protect
-- publication decisions without changing draft edits or property maintenance.
do $$
begin
 if not exists(select from pg_trigger where tgrelid='public.properties'::regclass
   and tgfoid='private.guard_provider_property_update()'::regprocedure and not tgisinternal) then
   create trigger agency_listing_decision before update of publication_status on public.properties
    for each row when (old.publication_status='pending_review' and new.publication_status in ('published','rejected'))
    execute function private.guard_provider_property_update();
 end if;
end $$;

-- Existing workflow triggers continue to deliver notifications and audit business events.
create function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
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
 insert into public.audit_events(actor,action,entity,record_id,previous_value,new_value,property_id,booking_id,reason)
 values(private.agency_actor(),action_name,tg_table_name,coalesce(j->>'id',j->>'provider_id',j->>'property_room_id'),
   prev,private.audit_fields(to_jsonb(new)),prop,booking,coalesce(j->>'status_reason',j->>'feedback',case when tg_table_name='verification_events' then j->>'notes' end));
 return null;
end $$;
do $$
declare t text;
begin
 foreach t in array array['agency_payment_terms','provider_payment_accounts','provider_ledger','financial_cases',
  'property_rooms','room_allocations','academic_sessions','property_room_features'] loop
   execute format('drop trigger if exists workspace_audit on public.%I',t);
 end loop;
 foreach t in array array['agency_payment_terms','provider_payment_accounts','provider_ledger','financial_cases',
  'property_rooms','room_allocations','academic_sessions','property_room_features','properties','room_reservations',
  'room_types','property_fees','universities','verification_events','property_detail_submissions','providers','portal_requests','maintenance_requests'] loop
   execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function private.audit_change()',t);
 end loop;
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
 insert into public.audit_events(actor,action,entity,record_id,detail,previous_value,new_value)
 values(private.agency_actor(),op,'agency_staff',new.id,new.email,private.audit_fields(to_jsonb(old)),private.audit_fields(to_jsonb(new)));
 return new;
end $$;

-- Only agency personnel can act on cancellation cases. Landlords cannot mutate inventory or bookings.
revoke execute on function public.cancel_tenant_booking(uuid) from public,anon,authenticated,service_role;
revoke insert,update,delete,truncate on public.room_reservations,public.room_allocations,public.exact_room_payment_obligations,
 public.property_rooms,public.room_occupancy_slots from public,anon,authenticated;
revoke all on function private.require_finance(),private.staff_metadata(),private.action_reason(),private.audit_fields(jsonb) from public,anon,authenticated;
