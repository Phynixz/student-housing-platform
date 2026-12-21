-- Booking check-in is an independently verified fact. Never infer it from the academic calendar.
create table public.booking_check_ins (
 revision bigint generated always as identity primary key,
 booking_id uuid not null references public.room_reservations,
 check_in date not null check (isfinite(check_in)),
 evidence text not null check (length(trim(evidence)) between 5 and 500),
 staff_id uuid not null references public.agency_staff,
 confirmed_at timestamptz not null default clock_timestamp()
);
create index latest_booking_check_in on public.booking_check_ins(booking_id,revision desc);
alter table public.booking_check_ins enable row level security;
revoke all on public.booking_check_ins from public,anon,authenticated,service_role;
grant select on public.booking_check_ins to service_role;
create trigger immutable_history before update or delete on public.booking_check_ins for each row execute function private.immutable_history();

create view public.confirmed_booking_dates as
 select distinct on (booking_id) booking_id,check_in,revision,confirmed_at from public.booking_check_ins
 order by booking_id,revision desc;
revoke all on public.confirmed_booking_dates from public,anon,authenticated;
grant select on public.confirmed_booking_dates to service_role;

create function public.confirm_booking_date(p_booking uuid,p_date date,p_previous bigint) returns bigint
language plpgsql security definer set search_path='' as $$
declare actor uuid; b public.room_reservations; prior public.confirmed_booking_dates; saved bigint;
begin
 perform private.require_finance();
 if auth.role() is distinct from 'service_role' then raise exception 'Agency verification required'; end if;
 select id into strict actor from public.agency_staff where email=private.agency_actor() and role in ('owner','finance') and status='active' and not must_reset;
 select * into strict b from public.room_reservations where id=p_booking for update;
 if b.status not in ('allocated','paid_awaiting_allocation') and not exists(
  select from public.financial_cases where booking_id=b.id and kind='cancellation' and status<>'closed')
 then raise exception 'Booking unavailable';end if;
 select * into prior from public.confirmed_booking_dates where booking_id=b.id;
 if prior.revision is distinct from p_previous then raise exception 'Refresh booking date';end if;
 if prior.check_in=p_date then return prior.revision;end if;
 insert into public.booking_check_ins(booking_id,check_in,evidence,staff_id)
 values(b.id,p_date,private.action_reason(),actor) returning revision into saved;
 insert into public.audit_events(actor,action,entity,record_id,booking_id,property_id,previous_value,new_value,reason)
 values(private.agency_actor(),'confirm_check_in','booking_check_ins',saved,b.id,b.property_id,
 jsonb_build_object('check_in',prior.check_in),jsonb_build_object('check_in',p_date),private.action_reason());
 return saved;
end $$;
revoke all on function public.confirm_booking_date(uuid,date,bigint) from public,anon,authenticated;
grant execute on function public.confirm_booking_date(uuid,date,bigint) to service_role;

-- The existing decision RPC already locks this reservation. Recheck under the same lock
-- so a forged date or a stale form cannot commit a decision or release the slot.
create function private.require_confirmed_arrival() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.confirmed_booking_dates where booking_id=new.booking_id and check_in=new.check_in)
 then raise exception 'Confirm the booking check-in date first';end if;
 return new;
end $$;
create trigger verified_arrival before insert on public.cancellation_decisions for each row execute function private.require_confirmed_arrival();

create or replace view public.cancellation_register as
select f.id,f.booking_id,f.student_id,f.created_at,f.status,f.feedback,f.reason,f.submitted_by,
 coalesce(f.cancellation_cause,'change_of_mind') reported_cause,b.status booking_status,b.session_starts_on,
 b.property_id,p.name property_name,pr.full_name student_name, c.reference,c.mode,c.paid_at,c.verified_at,
 paid.id payment_id,paid.actual_kobo paid_kobo,land.id landlord_split_id,agency.id agency_split_id,
 land.expected_kobo landlord_expected_kobo,agency.expected_kobo agency_expected_kobo,
 ls.actual_kobo landlord_received_kobo,ags.actual_kobo agency_received_kobo,c.processing_fee_kobo,
 rule.bps suggested_bps,rule.policy,round(paid.actual_kobo::numeric*rule.bps/10000)::bigint suggested_kobo,
 d.id decision_id,d.decision,d.cause,d.check_in,d.rule,d.refund_kobo,d.landlord_kobo,d.agency_kobo,d.decided_at,d.staff_id,d.evidence,
 case when d.decision='approved' and d.refund_kobo>0 then 'approved_not_sent'
  when d.decision='approved' then 'no_refund' when d.decision='rejected' then 'rejected' else f.status end refund_status,dates.check_in confirmed_check_in,dates.revision check_in_revision,
 (dates.revision is null and d.id is null) provisional
from public.financial_cases f join public.room_reservations b on b.id=f.booking_id
join public.properties p on p.id=b.property_id join public.profiles pr on pr.id=f.student_id
left join public.exact_room_checkouts c on c.booking_id=b.id
left join public.financial_transactions paid on paid.event_key='payment/'||c.reference||'/payment_verified/'
left join public.financial_transactions land on land.event_key='payment/'||c.reference||'/landlord_split/'
left join public.financial_transactions agency on agency.event_key='payment/'||c.reference||'/agency_split/'
left join public.financial_transactions ls on ls.related_id=land.id and ls.kind='settlement'
left join public.financial_transactions ags on ags.related_id=agency.id and ags.kind='settlement'
left join public.cancellation_decisions d on d.case_id=f.id
left join public.confirmed_booking_dates dates on dates.booking_id=b.id
left join lateral private.refund_rule(f.created_at,c.paid_at,dates.check_in,
 case when f.cancellation_cause in ('agency_failure','landlord_failure') then 'unavailable' else coalesce(f.cancellation_cause,'change_of_mind') end) rule on dates.check_in is not null
where f.kind='cancellation';
revoke all on public.cancellation_register from public,anon,authenticated;
grant select on public.cancellation_register to service_role;
