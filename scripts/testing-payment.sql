-- Use only with the readiness command, which supplies one validated test reference.
select s.student_total_kobo, s.paid_kobo, s.processing_fee_kobo, s.reconciliation_status,
 s.landlord_due_kobo, s.net_agency_kobo, s.approved_refund_kobo,
 s.split_instructed and s.fee_bearer='account' and s.band_revision is not null
 and s.service_fee_kobo=round(s.rent_kobo::numeric*s.commission_bps/10000)
 and s.landlord_due_kobo=s.rent_kobo+s.property_fees_kobo
 and s.net_agency_kobo=s.service_fee_kobo-s.processing_fee_kobo
 and s.service_fee_kobo+s.landlord_due_kobo=s.paid_kobo as balanced,
 (select count(*) from public.financial_transactions f
  where f.reference=s.reference and f.mode='test' and f.kind='payment_verified') as verified_entries,
 (select count(*) from public.paystack_event_log w
  where w.reference=s.reference and w.mode='test' and w.event='charge.success'
  and w.currency='NGN' and w.amount_kobo=s.student_total_kobo) as successful_deliveries,
 b.status as booking_status,
 (select count(*) from public.room_allocations a where a.booking_id=s.booking_id) as allocation_records,
 exists(select from public.financial_transactions f
  where f.reference=s.reference and f.kind='refund_approved' and f.status='approved_not_sent'
  and f.expected_kobo=s.approved_refund_kobo and f.actual_kobo is null) as liability_only
from public.payment_statement s join public.room_reservations b on b.id=s.booking_id
where s.mode='test' and s.reference='TEST_REFERENCE';
