create table public.exact_room_checkouts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.room_reservations(id) on delete restrict,
  obligation_id uuid not null references public.exact_room_payment_obligations(id) on delete restrict,
  attempt_id uuid not null unique references public.tenant_booking_payment_attempts(id) on delete restrict,
  reference text not null unique check (reference ~ '^dccr_[a-f0-9]{32}$'),
  mode text not null check (mode in ('test', 'live')),
  initialization_status text not null default 'initializing'
    check (initialization_status in ('initializing', 'ready', 'uncertain')),
  authorization_url text,
  gateway_transaction_id bigint,
  gateway_status text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exact_room_checkout_ready_url check (initialization_status <> 'ready' or authorization_url is not null)
);

create unique index exact_room_checkout_gateway_transaction
on public.exact_room_checkouts (mode, gateway_transaction_id)
where gateway_transaction_id is not null;

alter table public.exact_room_checkouts enable row level security;
create policy "students can read their exact room checkouts"
on public.exact_room_checkouts for select to authenticated
using (
  exists (
    select 1 from public.room_reservations booking
    where booking.id = exact_room_checkouts.booking_id
      and booking.student_user_id = (select auth.uid())
  )
);
revoke all on public.exact_room_checkouts from public, anon, authenticated, service_role;
grant select on public.exact_room_checkouts to authenticated, service_role;
grant update (initialization_status, authorization_url, updated_at)
on public.exact_room_checkouts to service_role;

create function public.begin_exact_room_checkout(
  p_booking_id uuid, p_student_id uuid, p_obligation_id uuid,
  p_reference text, p_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_booking public.room_reservations%rowtype;
  v_obligation public.exact_room_payment_obligations%rowtype;
  v_checkout public.exact_room_checkouts%rowtype;
  v_attempt_id uuid;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required.';
  end if;
  if p_reference !~ '^dccr_[a-f0-9]{32}$' or p_mode not in ('test', 'live') then
    raise exception 'Invalid checkout reference or mode.';
  end if;
  select * into v_booking from public.room_reservations
  where id = p_booking_id and student_user_id = p_student_id for update;
  if not found or v_booking.property_room_id is null or v_booking.occupancy_slot_id is null then
    raise exception 'Exact-room booking not found.';
  end if;
  select * into v_obligation from public.exact_room_payment_obligations
  where id = p_obligation_id and booking_id = v_booking.id;
  if not found then
    raise exception 'Payment obligation not found.';
  end if;
  select * into v_checkout from public.exact_room_checkouts where booking_id = v_booking.id;
  if found then
    if v_checkout.obligation_id <> v_obligation.id or v_checkout.mode <> p_mode then
      raise exception 'Existing checkout does not match the payment obligation or mode.';
    end if;
    if v_booking.status not in ('payment_pending', 'reconciliation_required')
       or not exists (
         select 1 from public.tenant_booking_payment_attempts
         where id = v_checkout.attempt_id and status in ('pending', 'uncertain')
       ) then
      raise exception 'This checkout is no longer awaiting payment.';
    end if;
    return jsonb_build_object(
      'should_initialize', false, 'reference', v_checkout.reference,
      'initialization_status', v_checkout.initialization_status,
      'authorization_url', v_checkout.authorization_url
    );
  end if;
  v_attempt_id := public.start_tenant_booking_payment(v_booking.id, p_reference);
  insert into public.exact_room_checkouts (booking_id, obligation_id, attempt_id, reference, mode)
  values (v_booking.id, v_obligation.id, v_attempt_id, p_reference, p_mode);
  return jsonb_build_object(
    'should_initialize', true, 'reference', p_reference,
    'amount_kobo', v_obligation.amount_kobo, 'currency', v_obligation.currency
  );
end;
$function$;

revoke all on function public.begin_exact_room_checkout(uuid, uuid, uuid, text, text)
from public, anon, authenticated;
grant execute on function public.begin_exact_room_checkout(uuid, uuid, uuid, text, text)
to service_role;

create function public.record_exact_room_checkout_verification(
  p_reference text, p_gateway_status text, p_transaction_id bigint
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
  select * into v_checkout from public.exact_room_checkouts
  where reference = p_reference for update;
  if not found then raise exception 'Checkout not found.'; end if;
  select * into v_attempt from public.tenant_booking_payment_attempts
  where id = v_checkout.attempt_id;
  if v_checkout.gateway_transaction_id is not null
     and v_checkout.gateway_transaction_id <> p_transaction_id then
    raise exception 'Gateway transaction identity changed.';
  end if;
  if p_gateway_status = 'success' then
    perform public.record_tenant_booking_payment_outcome(p_reference, 'succeeded', 'Paystack payment independently verified.');
  elsif v_attempt.status in ('pending', 'uncertain') then
    perform public.record_tenant_booking_payment_outcome(p_reference, 'uncertain', 'Paystack payment requires reconciliation.');
  end if;
  update public.exact_room_checkouts
  set gateway_transaction_id = p_transaction_id,
      gateway_status = case when v_attempt.status = 'succeeded' then gateway_status else p_gateway_status end,
      verified_at = case when p_gateway_status = 'success' then coalesce(verified_at, clock_timestamp()) else verified_at end,
      updated_at = clock_timestamp()
  where id = v_checkout.id;
  return v_checkout.booking_id;
end;
$function$;

revoke all on function public.record_exact_room_checkout_verification(text, text, bigint)
from public, anon, authenticated;
grant execute on function public.record_exact_room_checkout_verification(text, text, bigint)
to service_role;

create function public.mark_exact_room_checkout_uncertain(p_reference text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_checkout public.exact_room_checkouts%rowtype;
  v_status text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required.';
  end if;
  select * into v_checkout from public.exact_room_checkouts where reference = p_reference for update;
  if not found then raise exception 'Checkout not found.'; end if;
  select status into v_status from public.tenant_booking_payment_attempts where id = v_checkout.attempt_id;
  if v_status in ('pending', 'uncertain') then
    perform public.record_tenant_booking_payment_outcome(
      p_reference, 'uncertain', 'Gateway verification was inconclusive; retain the reserved slot.'
    );
  end if;
end;
$function$;

revoke all on function public.mark_exact_room_checkout_uncertain(text)
from public, anon, authenticated;
grant execute on function public.mark_exact_room_checkout_uncertain(text) to service_role;

create function public.get_exact_room_checkout_admin_queue()
returns table (
  reference text, mode text, student_name text, student_id uuid, property_name text,
  room_code text, session_name text, amount_kobo bigint, payment_status text,
  gateway_status text, verified_at timestamptz, booking_status text,
  allocation_confirmed boolean, initialization_status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted server access is required.';
  end if;
  return query
  select checkout.reference, checkout.mode, profile.full_name, booking.student_user_id,
         property.name, room.room_code, session.name, obligation.amount_kobo,
         attempt.status, checkout.gateway_status, checkout.verified_at, booking.status,
         exists (
           select 1 from public.room_allocations allocation
           where allocation.booking_id = booking.id
             and allocation.property_room_id = booking.property_room_id
             and allocation.occupancy_slot_id = booking.occupancy_slot_id
             and allocation.allocation_source = 'automatic'
         ),
         checkout.initialization_status, checkout.created_at
  from public.exact_room_checkouts checkout
  join public.room_reservations booking on booking.id = checkout.booking_id
  left join public.profiles profile on profile.id = booking.student_user_id
  join public.properties property on property.id = booking.property_id
  join public.property_rooms room on room.id = booking.property_room_id
  join public.academic_sessions session on session.id = booking.academic_session_id
  join public.exact_room_payment_obligations obligation on obligation.id = checkout.obligation_id
  join public.tenant_booking_payment_attempts attempt on attempt.id = checkout.attempt_id
  order by case when booking.status in ('payment_pending', 'reconciliation_required', 'paid_awaiting_allocation') then 0 else 1 end,
           checkout.created_at desc;
end;
$function$;

revoke all on function public.get_exact_room_checkout_admin_queue()
from public, anon, authenticated;
grant execute on function public.get_exact_room_checkout_admin_queue() to service_role;
