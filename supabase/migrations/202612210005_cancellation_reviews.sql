-- Review and approval only. No payment instruction or refund execution endpoint.
alter table public.financial_cases add column cancellation_cause text,
 add column submitted_by text;
create table public.cancellation_decisions(
 id uuid primary key default gen_random_uuid(), case_id uuid not null unique references public.financial_cases,
 booking_id uuid not null references public.room_reservations, decision text not null check(decision in ('approved','rejected')),
 cause text not null, rule text not null,check_in date not null, requested_at timestamptz not null,
 paid_at timestamptz,reference text, payment_id uuid references public.financial_transactions,
 landlord_split_id uuid references public.financial_transactions,agency_split_id uuid references public.financial_transactions,
 paid_kobo bigint not null,rate_bps integer, refund_kobo bigint not null check(refund_kobo between 0 and paid_kobo),
 landlord_kobo bigint,agency_kobo bigint,
 evidence text not null,feedback text not null,staff_id uuid not null references public.agency_staff,
 decided_at timestamptz not null default clock_timestamp(),
 check((landlord_kobo is null and agency_kobo is null) or (landlord_kobo>=0 and agency_kobo>=0 and landlord_kobo+agency_kobo=refund_kobo))
);
create unique index one_approved_cancellation on public.cancellation_decisions(booking_id) where decision='approved';
create unique index one_authorisation_per_payment on public.cancellation_decisions(payment_id) where decision='approved';
alter table public.cancellation_decisions enable row level security;
revoke all on public.cancellation_decisions from public,anon,authenticated,service_role;
grant select on public.cancellation_decisions to service_role;
create trigger immutable_history before update or delete on public.cancellation_decisions for each row execute function private.immutable_history();

create function private.refund_rule(requested timestamptz, paid timestamptz, arrival date, cause text,
 out bps integer, out policy text)
language plpgsql immutable set search_path='' as $$
declare days integer:=arrival-(requested at time zone 'Africa/Lagos')::date;
begin
 if cause in ('landlord_failure','agency_failure') then bps:=10000;policy:='confirmed_failure';
 elsif days<=0 then
  if cause='change_of_mind' then bps:=0;policy:='after_check_in';else policy:='documented_review';end if;
 elsif days<7 then policy:='late_review';
 elsif paid is null or requested<paid then policy:='verify_payment_time';
 elsif requested-paid<=interval '48 hours' then bps:=10000;policy:='within_48_hours';
 elsif days>30 then bps:=9000;policy:='over_30_days';
 elsif days>=15 then bps:=7500;policy:='15_to_30_days';
 else bps:=5000;policy:='7_to_14_days';end if;
end $$;
revoke all on function private.refund_rule(timestamptz,timestamptz,date,text) from public,anon,authenticated;
grant execute on function private.refund_rule(timestamptz,timestamptz,date,text) to service_role;

create function public.request_cancellation(p_booking uuid,p_cause text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare b public.room_reservations;actor text:=private.agency_actor(); ticket uuid;staff boolean;
begin
 if auth.role() is distinct from 'service_role' or p_cause is null or p_cause not in
  ('change_of_mind','defect','misrepresentation','breach','unavailable','landlord_failure','agency_failure')
  or coalesce(length(trim(p_reason)),0) not between 5 and 1500 then raise exception 'Invalid request';end if;
 select * into strict b from public.room_reservations where id=p_booking for update;
 staff:=exists(select from public.agency_staff where email=actor and status='active' and not must_reset and role in ('owner','finance'));
 if staff then perform private.require_finance();
 elsif actor is distinct from b.student_user_id::text or p_cause in ('landlord_failure','agency_failure')
   or not exists(select from public.profiles where id=b.student_user_id and role='student')
  then raise exception 'Student or agency required';end if;
 if b.status not in ('held','payment_pending','paid_awaiting_allocation','allocated','reconciliation_required')
   or (b.status='held' and b.hold_expires_at<=clock_timestamp())
   or exists(select from public.cancellation_decisions where booking_id=b.id and decision='approved')
  then raise exception 'Inactive booking';end if;
 insert into public.financial_cases(booking_id,student_id,kind,reason,cancellation_cause,submitted_by)
 values(b.id,b.student_user_id,'cancellation',trim(p_reason),p_cause,actor) returning id into ticket;
 insert into public.account_notifications(recipient,message) values(b.student_user_id,
 'Cancellation review opened for booking '||left(b.id::text,8)||'. Your booking is unchanged pending a decision.');
 insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,kind,status,recipient,
 expected_kobo,actual_kobo,processor,mode,related_id,evidence)
 select 'review/'||ticket,t.reference,t.booking_id,t.student_id,t.property_id,t.provider_id,'refund_requested','pending','student',
 null,null,'review',t.mode,t.id,ticket::text from public.financial_transactions t where t.booking_id=b.id and t.kind='payment_verified';
 return ticket;
end $$;
revoke all on function public.request_cancellation(uuid,text,text) from public,anon,authenticated;
grant execute on function public.request_cancellation(uuid,text,text) to service_role;

-- A single view is used by the case workspace and the decision function.
create view public.cancellation_register as
select f.id,f.booking_id,f.student_id,f.created_at,f.status,f.feedback,f.reason,f.submitted_by,
 coalesce(f.cancellation_cause,'change_of_mind') reported_cause,b.status booking_status,b.session_starts_on,
 b.property_id,p.name property_name,pr.full_name student_name, c.reference,c.mode,c.paid_at,c.verified_at,
 paid.id payment_id,paid.actual_kobo paid_kobo,land.id landlord_split_id,agency.id agency_split_id,
 land.expected_kobo landlord_expected_kobo,agency.expected_kobo agency_expected_kobo,
 ls.actual_kobo landlord_received_kobo,ags.actual_kobo agency_received_kobo,c.processing_fee_kobo,
 rule.bps suggested_bps,rule.policy,round(paid.actual_kobo::numeric*rule.bps/10000)::bigint suggested_kobo,
 d.id decision_id,d.decision,d.cause,d.check_in,d.rule,d.refund_kobo,d.landlord_kobo,d.agency_kobo,d.decided_at,d.staff_id,d.evidence,
 case when d.decision='approved' and d.refund_kobo>0 then 'approved_not_sent'
  when d.decision='approved' then 'no_refund' when d.decision='rejected' then 'rejected' else f.status end refund_status
from public.financial_cases f join public.room_reservations b on b.id=f.booking_id
join public.properties p on p.id=b.property_id join public.profiles pr on pr.id=f.student_id
left join public.exact_room_checkouts c on c.booking_id=b.id
left join public.financial_transactions paid on paid.event_key='payment/'||c.reference||'/payment_verified/'
left join public.financial_transactions land on land.event_key='payment/'||c.reference||'/landlord_split/'
left join public.financial_transactions agency on agency.event_key='payment/'||c.reference||'/agency_split/'
left join public.financial_transactions ls on ls.related_id=land.id and ls.kind='settlement'
left join public.financial_transactions ags on ags.related_id=agency.id and ags.kind='settlement'
left join public.cancellation_decisions d on d.case_id=f.id
cross join lateral private.refund_rule(f.created_at,c.paid_at,b.session_starts_on,
 case when f.cancellation_cause in ('agency_failure','landlord_failure') then 'unavailable' else coalesce(f.cancellation_cause,'change_of_mind') end) rule
where f.kind='cancellation';
revoke all on public.cancellation_register from public,anon,authenticated;
grant select on public.cancellation_register to service_role;

create function public.decide_cancellation(p_case uuid,p_decision text,p_cause text,p_arrival date,
 p_manual bigint,p_evidence text,p_feedback text,p_previous text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.cancellation_register; staff uuid; bps integer;policy text; refund bigint:=0; landlord bigint;agency bigint;
 approved boolean:=p_decision='approved'; entry uuid; amount bigint; msg text; event_id uuid;
begin
 perform private.require_finance();
 select id into staff from public.agency_staff where email=private.agency_actor() and role='owner';
 if staff is null or auth.role() is distinct from 'service_role' then raise exception 'Owner required';end if;
 if p_decision is null or p_decision not in ('approved','rejected') or p_cause is null or p_cause not in
   ('landlord_failure','agency_failure','defect','misrepresentation','breach','change_of_mind')
   or p_arrival is null or coalesce(length(trim(p_evidence)),0) not between 5 and 500
   or coalesce(length(trim(p_feedback)),0) not between 5 and 600 then raise exception 'Incomplete review';end if;
 perform 1 from public.financial_cases where id=p_case and kind='cancellation' and status=p_previous and status<>'closed' for update;
 if not found then raise exception 'Refresh the case';end if;
 perform 1 from public.room_reservations where id=(select booking_id from public.financial_cases where id=p_case) for update;
 select * into strict r from public.cancellation_register where id=p_case;
 amount:=coalesce(r.paid_kobo,0);
 select * into bps,policy from private.refund_rule(r.created_at,r.paid_at,p_arrival,p_cause);
 if approved then
  if r.booking_status='held' and r.reference is null then policy:='unpaid_hold'; bps:=0;
  elsif r.booking_status not in ('allocated','paid_awaiting_allocation') or r.payment_id is null or amount<=0
    or exists(select from public.financial_transactions where reference=r.reference and (kind='reversal' or status in ('refunded','reversed')))
   then raise exception 'Reconcile payment before approval';
  elsif r.created_at<coalesce(r.paid_at,r.verified_at) then raise exception 'Request predates payment';end if;
  if bps is null then
    if p_manual is null or p_manual<0 or p_manual>amount then raise exception 'Document a manual amount';end if;
    refund:=p_manual;
  else
    if p_manual is not null then raise exception 'Policy amount cannot be overridden';end if;
    refund:=round(amount::numeric*bps/10000)::bigint;
  end if;
  if r.landlord_split_id is not null and r.agency_split_id is not null then
    if r.landlord_expected_kobo+r.agency_expected_kobo<>amount then raise exception 'Split imbalance';end if;
    landlord:=round(refund::numeric*r.landlord_expected_kobo/amount)::bigint; agency:=refund-landlord;
  end if;
 elsif p_cause in ('landlord_failure','agency_failure') then raise exception 'Confirmed failure requires full refund';
 end if;
 insert into public.cancellation_decisions(case_id,booking_id,decision,cause,rule,check_in,requested_at,paid_at,reference,
  payment_id,landlord_split_id,agency_split_id,paid_kobo,rate_bps,refund_kobo,landlord_kobo,agency_kobo,evidence,feedback,staff_id)
 values(r.id,r.booking_id,p_decision,p_cause,policy,p_arrival,r.created_at,r.paid_at,r.reference,r.payment_id,
  r.landlord_split_id,r.agency_split_id,amount,bps,refund,landlord,agency,trim(p_evidence),trim(p_feedback),staff)
 returning id into entry;
 msg:=case when approved then 'Cancellation approved. '||case when refund>0 then 'Refund approved for NGN '||
  (refund::numeric/100)::numeric(20,2)||'. No money has been sent. ' else 'No refund is due. ' end
  else 'Cancellation rejected. ' end||trim(p_feedback);
 update public.financial_cases set status='closed',feedback=msg where id=r.id;
 if approved then
   update public.room_reservations set status='cancelled',status_reason='Agency cancellation decision '||entry,
     updated_at=clock_timestamp() where id=r.booking_id;
 end if;
 if r.payment_id is not null then
  insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,
   kind,status,recipient,expected_kobo,actual_kobo,processor,mode,related_id,evidence,reason)
  select 'decision/'||entry,t.reference,t.booking_id,t.student_id,t.property_id,t.provider_id,'refund_'||p_decision,
   case when approved and refund>0 then 'approved_not_sent' when approved then 'no_refund' else 'rejected' end,
   'student',refund,null,'review',t.mode,t.id,entry::text,policy from public.financial_transactions t where t.id=r.payment_id
   returning id into event_id;
 end if;
 begin
 insert into public.audit_events(actor,entity,action,record_id,property_id,booking_id,transaction_id,previous_value,new_value)
 values(private.agency_actor(),'financial_cases','refund_'||p_decision,r.id,r.property_id,r.booking_id,event_id,
 jsonb_build_object('status',r.status),jsonb_build_object('decision',entry,'cause',p_cause,'rule',policy,'refund_kobo',refund,
 'landlord_kobo',landlord,'agency_kobo',agency,'execution','disabled'));
 exception when others then raise warning 'Cancellation audit unavailable (%)',sqlstate;end;
 return entry;
end $$;
revoke all on function public.decide_cancellation(uuid,text,text,date,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.decide_cancellation(uuid,text,text,date,bigint,text,text,text) to service_role;

create or replace function private.guard_tenant_booking_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_has_success boolean;
  v_has_active_allocation boolean;
  v_has_pending_attempt boolean;
begin
  if old.student_user_id is distinct from new.student_user_id
     or old.university_id is distinct from new.university_id
     or old.property_id is distinct from new.property_id
     or old.room_type_id is distinct from new.room_type_id
     or old.academic_session_id is distinct from new.academic_session_id
     or old.session_starts_on is distinct from new.session_starts_on
     or old.session_ends_on is distinct from new.session_ends_on
     or old.hold_expires_at is distinct from new.hold_expires_at
     or old.created_at is distinct from new.created_at then
    raise exception 'Booking identity, session dates, and initial hold expiry are immutable.';
  end if;

  if old.payment_started_at is not null
     and old.payment_started_at is distinct from new.payment_started_at then
    raise exception 'The payment initiation timestamp is immutable once set.';
  end if;

  if old.payment_started_at is null
     and new.payment_started_at is not null
     and not (old.status = 'held' and new.status = 'payment_pending') then
    raise exception 'Payment can only start during the held-to-payment_pending transition.';
  end if;

  if new.status_reason is distinct from old.status_reason
     and new.status is not distinct from old.status then
    raise exception 'A booking reason can only change with a state transition.';
  end if;

  if old.status is distinct from new.status then
    if length(btrim(new.status_reason)) not between 1 and 1000 then
      raise exception 'A state transition reason is required.';
    end if;

    -- A locked, approved agency decision is the only new paid release path.
    -- Allocation rows remain as history. Availability is governed by reservation status.
    if new.status='cancelled' and old.status in ('paid_awaiting_allocation','allocated')
       and auth.role()='service_role' and exists(
         select from public.cancellation_decisions d join public.agency_staff s on s.id=d.staff_id
         where d.booking_id=old.id and d.decision='approved' and s.email=private.agency_actor()
         and s.role='owner' and s.status='active' and not s.must_reset
         and new.status_reason='Agency cancellation decision '||d.id
       ) then return new;end if;
    if not (
      (old.status = 'held' and new.status in (
        'payment_pending', 'expired', 'cancelled', 'reconciliation_required'
      ))
      or (old.status = 'payment_pending' and new.status in (
        'paid_awaiting_allocation', 'payment_failed', 'reconciliation_required'
      ))
      or (old.status = 'paid_awaiting_allocation' and new.status in (
        'allocated', 'reconciliation_required'
      ))
      or (old.status = 'allocated' and new.status = 'reconciliation_required')
      or (old.status = 'reconciliation_required' and new.status in (
        'paid_awaiting_allocation', 'allocated', 'payment_failed', 'cancelled'
      ))
      or (old.status in ('expired', 'cancelled', 'payment_failed')
          and new.status = 'reconciliation_required')
    ) then
      raise exception 'Unsupported booking state transition: % to %.', old.status, new.status;
    end if;

    if new.status = 'payment_pending' then
      select exists (
        select 1
        from public.tenant_booking_payment_attempts attempt
        where attempt.booking_id = new.id
          and attempt.status in ('pending', 'uncertain')
      ) into v_has_pending_attempt;
      if new.payment_started_at is null or not v_has_pending_attempt then
        raise exception 'A pending payment attempt is required before entering payment_pending.';
      end if;
    end if;

    if new.status = 'expired'
       and (
         new.payment_started_at is not null
         or new.hold_expires_at > clock_timestamp()
       ) then
      raise exception 'Only an uninitiated hold past its expiry may expire.';
    end if;

    if new.status = 'cancelled' and new.payment_started_at is not null then
      raise exception 'A booking cannot be cancelled after payment initiation.';
    end if;

    if new.status = 'paid_awaiting_allocation' then
      select exists (
        select 1
        from public.tenant_booking_payment_attempts attempt
        where attempt.booking_id = new.id
          and attempt.status = 'succeeded'
      ) into v_has_success;
      if not v_has_success then
        raise exception 'A server-verified successful payment is required before allocation.';
      end if;
    end if;

    if new.status = 'allocated' then
      select exists (
        select 1
        from public.room_allocations allocation
        where allocation.booking_id = new.id
      ) into v_has_active_allocation;
      if not v_has_active_allocation then
        raise exception 'An agency room allocation is required before entering allocated.';
      end if;
    end if;
  end if;

  return new;
end;
$function$;


-- Old case endpoints may still mark a case under review, but cannot close a
-- managed cancellation outside the decision transaction.
create function private.guard_cancellation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.kind='cancellation' and new.status='closed' and
  (old.cancellation_cause is not null or exists(select from public.exact_room_checkouts where booking_id=old.booking_id and verified_at is not null))
  and not exists(select from public.cancellation_decisions where case_id=old.id) then raise exception 'Cancellation decision required'; end if;
 return new;
end $$;
create trigger cancellation_decision_required before update on public.financial_cases for each row execute function private.guard_cancellation();
