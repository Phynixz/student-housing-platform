-- Read-only projections over immutable quotes, verified transactions and statement evidence.
grant execute on function private.bands_on(date) to service_role;
create function public.rent_fee_preview(p_rent_kobo bigint) returns bigint
language sql stable security definer set search_path='' as $$
 select round(p_rent_kobo::numeric*rate_bps/10000)::bigint from public.current_commission_bands
 where enabled and p_rent_kobo>=min_kobo and (max_kobo is null or p_rent_kobo<max_kobo)
$$;
revoke all on function public.rent_fee_preview(bigint) from public,anon,authenticated;
grant execute on function public.rent_fee_preview(bigint) to service_role;

create function private.disable_reserve_entries() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind in ('reserve_credit','reserve_debit') then raise exception 'Reserve entries disabled';end if;
 return new;
end $$;
create trigger reserve_entries_disabled before insert on public.provider_ledger
 for each row execute function private.disable_reserve_entries();

create view public.payment_statement as
with payments as (
 select c.reference,c.mode,c.booking_id,b.property_id,b.student_user_id student_id,p.name property_name,
 coalesce(o.quoted_provider_id,t.provider_id,land.provider_id) provider_id,
 c.created_at,c.paid_at,c.verified_at,c.processing_fee_kobo,
 coalesce(c.gateway_status,c.initialization_status) payment_status,
 c.split_instructed,paid.actual_kobo paid_kobo,
 (o.fee_snapshot->0->>'amount_kobo')::bigint rent_kobo,
 o.amount_kobo student_total_kobo,o.commission_bps,o.band_revision,
 coalesce(o.service_fee_kobo,0) service_fee_kobo,coalesce(o.commission_kobo,0) legacy_commission_kobo,
 case when o.band_revision is not null then 'account' else t.bearer end fee_bearer,
 o.provider_share_kobo,ls.actual_kobo landlord_received_kobo,ags.actual_kobo agency_received_kobo,
 ls.evidence landlord_statement,ags.evidence agency_statement,
 ls.created_at landlord_recorded_at,ags.created_at agency_recorded_at,
 d.refund_kobo approved_refund_kobo,d.landlord_kobo landlord_refund_kobo,d.agency_kobo agency_refund_kobo,
 exists(select from public.financial_transactions x where x.reference=c.reference and x.kind='reversal') reversed,
 (select count(*) from public.financial_cases f where f.booking_id=c.booking_id and f.kind in ('chargeback','reversal') and f.status<>'closed') open_disputes
 from public.exact_room_checkouts c
 join public.room_reservations b on b.id=c.booking_id join public.properties p on p.id=b.property_id
 join public.exact_room_payment_obligations o on o.id=c.obligation_id
 left join public.agency_payment_terms t on t.id=o.terms_id
 left join public.financial_transactions paid on paid.event_key='payment/'||c.reference||'/payment_verified/'
 left join public.financial_transactions land on land.event_key='payment/'||c.reference||'/landlord_split/'
 left join public.financial_transactions agency on agency.event_key='payment/'||c.reference||'/agency_split/'
 left join public.financial_transactions ls on ls.event_key='settlement/'||land.id
 left join public.financial_transactions ags on ags.event_key='settlement/'||agency.id
 left join public.cancellation_decisions d on d.payment_id=paid.id and d.decision='approved'
), amounts as (
 select s.*,v.display_name provider_name,student_total_kobo-rent_kobo-service_fee_kobo property_fees_kobo,
 provider_share_kobo-case when fee_bearer='subaccount' then processing_fee_kobo else 0 end landlord_due_kobo,
 student_total_kobo-provider_share_kobo-case when fee_bearer='account' then processing_fee_kobo else 0 end net_agency_kobo
 from payments s left join public.providers v on v.id=s.provider_id
)
select a.*,landlord_received_kobo-landlord_due_kobo landlord_variance_kobo,
 agency_received_kobo-net_agency_kobo agency_variance_kobo,
 case when reversed then 'reversed' when paid_kobo is null then 'unverified'
 when not split_instructed or provider_share_kobo is null then 'missing_split'
 when processing_fee_kobo is null then 'missing_charge'
 when landlord_received_kobo<>landlord_due_kobo or agency_received_kobo<>net_agency_kobo then 'difference'
 when landlord_received_kobo is null or agency_received_kobo is null then 'awaiting_statement'
 else 'matched' end reconciliation_status
from amounts a;

create view public.finance_case_report as
select f.id,f.booking_id,b.property_id,p.name property_name,c.reference,coalesce(c.mode,'unpaid') mode,
 f.created_at,f.kind,f.status,f.event_key,f.cancellation_cause,c.paid_kobo,d.decision,d.decided_at,d.staff_id,
 d.cause,d.check_in,d.rule,d.rate_bps,d.refund_kobo,d.landlord_kobo,d.agency_kobo,
 c.landlord_received_kobo,c.agency_received_kobo,c.reconciliation_status,
 case when d.refund_kobo>0 then 'approved_not_sent' when d.decision='approved' then 'no_refund'
 when d.decision='rejected' then 'rejected' else f.status end refund_status
from public.financial_cases f join public.room_reservations b on b.id=f.booking_id
join public.properties p on p.id=b.property_id
left join public.payment_statement c on c.booking_id=f.booking_id
left join public.cancellation_decisions d on d.case_id=f.id;

revoke all on public.finance_case_report,public.payment_statement from public,anon,authenticated;
grant select on public.finance_case_report,public.payment_statement to service_role;
create function public.financial_summary(p_mode text,p_from timestamptz,p_to timestamptz,p_property uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with cohort as (
 select * from public.payment_statement where mode=p_mode and (p_property is null or property_id=p_property)
 and (p_from is null or created_at>=p_from) and (p_to is null or created_at<p_to)
 ), verified as (select * from cohort where paid_kobo is not null and not reversed)
 select jsonb_build_object(
 'attempts',(select count(*) from cohort),'verified',count(*),
 'paid',coalesce(sum(paid_kobo),0),'rent',coalesce(sum(rent_kobo),0),
 'service',coalesce(sum(service_fee_kobo),0),'legacy',coalesce(sum(legacy_commission_kobo),0),
 'charges',coalesce(sum(processing_fee_kobo),0),'missing_fees',count(*)-count(processing_fee_kobo),
 'net',sum(net_agency_kobo),'missing_net',count(*)-count(net_agency_kobo),
 'landlord_due',sum(landlord_due_kobo),'landlord_received',sum(landlord_received_kobo),
 'agency_received',sum(agency_received_kobo),'exceptions',count(*) filter(where reconciliation_status<>'matched'),
 'disputes',(select coalesce(sum(open_disputes),0) from cohort),
 'reversed',(select count(*) from cohort where reversed),
 'approved',(select coalesce(sum(approved_refund_kobo),0) from cohort)
 ) from verified
$$;
revoke all on function public.financial_summary(text,timestamptz,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.financial_summary(text,timestamptz,timestamptz,uuid) to service_role;

-- Return only prices for publicly listed room types. Administrative revisions and reasons stay private.
create function public.public_service_fees(p_rooms uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(r.id,public.rent_fee_preview(round(r.annual_rent*100)::bigint)),'{}'::jsonb)
 from public.room_types r join public.properties p on p.id=r.property_id
 where p.publication_status='published' and p.verification_status='verified' and r.id=any(p_rooms)
$$;
revoke all on function public.public_service_fees(uuid[]) from public;
grant execute on function public.public_service_fees(uuid[]) to anon,authenticated,service_role;

-- Only live landlord proceeds belong in the portal's revenue and occupancy reports.
create function public.own_room_collections(p_provider uuid) returns table(
 id uuid,status text,amount_kobo bigint,currency text,reference text,property_id uuid,room_type_id uuid,
 paid_at timestamptz,verified_at timestamptz,created_at timestamptz,properties jsonb,room_types jsonb)
language sql stable security definer set search_path='' as $$
 select s.booking_id,case when s.reversed then 'reversed' else 'paid' end,s.landlord_due_kobo,'NGN',s.reference,s.property_id,
 b.room_type_id,s.paid_at,s.verified_at,s.created_at,jsonb_build_object('name',p.name,'slug',p.slug),jsonb_build_object('name',r.name)
 from public.payment_statement s join public.providers v on v.id=s.provider_id
 join public.room_reservations b on b.id=s.booking_id join public.properties p on p.id=b.property_id
 join public.room_types r on r.id=b.room_type_id
 where v.id=p_provider and v.profile_id=auth.uid() and v.provider_type in ('landlord','property_manager')
 and s.mode='live' and s.paid_kobo is not null and s.landlord_due_kobo is not null order by s.created_at desc
$$;
revoke all on function public.own_room_collections(uuid) from public,anon;
grant execute on function public.own_room_collections(uuid) to authenticated;
