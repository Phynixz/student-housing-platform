create or replace function public.record_exact_room_checkout_verification(
  p_reference text,
  p_gateway_status text,
  p_transaction_id bigint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_checkout public.exact_room_checkouts%rowtype;
  v_attempt public.tenant_booking_payment_attempts%rowtype;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required.';
  end if;
  if p_gateway_status is null or length(p_gateway_status) not between 1 and 80
     or p_transaction_id is null or p_transaction_id <= 0 then
    raise exception 'Invalid gateway verification.';
  end if;

  select * into v_checkout
  from public.exact_room_checkouts
  where reference = p_reference
  for update;
  if not found then
    raise exception 'Checkout not found.';
  end if;

  select * into v_attempt
  from public.tenant_booking_payment_attempts
  where id = v_checkout.attempt_id;
  if v_checkout.gateway_transaction_id is not null
     and v_checkout.gateway_transaction_id <> p_transaction_id then
    raise exception 'Gateway transaction identity changed.';
  end if;

  if p_gateway_status = 'success' then
    perform public.record_tenant_booking_payment_outcome(
      p_reference, 'succeeded', 'Paystack payment independently verified.'
    );
  elsif p_gateway_status = 'failed' then
    perform public.record_tenant_booking_payment_outcome(
      p_reference, 'failed', 'Paystack payment failure independently verified.'
    );
  elsif v_attempt.status in ('pending', 'uncertain') then
    perform public.record_tenant_booking_payment_outcome(
      p_reference, 'uncertain', 'Paystack payment requires reconciliation.'
    );
  end if;

  update public.exact_room_checkouts
  set gateway_transaction_id = p_transaction_id,
      gateway_status = case
        when v_attempt.status in ('succeeded', 'failed')
          and not (v_attempt.status = 'failed' and p_gateway_status = 'success')
          then gateway_status
        else p_gateway_status
      end,
      verified_at = case
        when p_gateway_status = 'success' then coalesce(verified_at, clock_timestamp())
        else verified_at
      end,
      updated_at = clock_timestamp()
  where id = v_checkout.id;

  return v_checkout.booking_id;
end;
$function$;

revoke all on function public.record_exact_room_checkout_verification(text, text, bigint)
from public, anon, authenticated;
grant execute on function public.record_exact_room_checkout_verification(text, text, bigint)
to service_role;
