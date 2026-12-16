create table public.exact_room_payment_obligations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.room_reservations(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo between 1 and 9007199254740991),
  currency text not null check (currency = 'NGN'),
  fee_snapshot jsonb not null check (jsonb_typeof(fee_snapshot) = 'array'),
  created_at timestamptz not null default now()
);

alter table public.exact_room_payment_obligations enable row level security;

create policy "students can read their exact room payment obligation"
on public.exact_room_payment_obligations
for select to authenticated
using (
  exists (
    select 1
    from public.room_reservations booking
    where booking.id = exact_room_payment_obligations.booking_id
      and booking.student_user_id = (select auth.uid())
  )
);

revoke all on public.exact_room_payment_obligations
from public, anon, authenticated, service_role;
grant select on public.exact_room_payment_obligations to authenticated, service_role;

create function private.prevent_exact_room_obligation_change()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'A payment obligation cannot be changed or deleted.';
end;
$function$;

revoke all on function private.prevent_exact_room_obligation_change()
from public, anon, authenticated, service_role;

create trigger exact_room_payment_obligation_immutable
before update or delete on public.exact_room_payment_obligations
for each row execute function private.prevent_exact_room_obligation_change();

create function public.prepare_exact_room_payment_obligation(p_booking_id uuid)
returns public.exact_room_payment_obligations
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_student_id uuid := (select auth.uid());
  v_booking public.room_reservations%rowtype;
  v_obligation public.exact_room_payment_obligations%rowtype;
  v_rent numeric;
  v_required_fees numeric;
  v_fee_snapshot jsonb;
  v_amount_kobo numeric;
begin
  if coalesce((select auth.role()), '') <> 'authenticated'
     or v_student_id is null
     or not exists (
       select 1 from public.profiles
       where id = v_student_id and role = 'student'
     ) then
    raise exception 'An authenticated student account is required.';
  end if;

  lock table public.room_types, public.property_fees in share mode;

  select booking.* into v_booking
  from public.room_reservations booking
  where booking.id = p_booking_id and booking.student_user_id = v_student_id
  for update;
  if not found or v_booking.property_room_id is null or v_booking.occupancy_slot_id is null then
    raise exception 'Your exact-room booking could not be found.';
  end if;

  select obligation.* into v_obligation
  from public.exact_room_payment_obligations obligation
  where obligation.booking_id = v_booking.id;
  if found then
    return v_obligation;
  end if;

  if v_booking.status <> 'held'
     or v_booking.payment_started_at is not null
     or v_booking.hold_expires_at <= clock_timestamp() then
    raise exception 'The room hold is no longer available for a payment quote.';
  end if;

  select room_type.annual_rent into v_rent
  from public.room_types room_type
  where room_type.id = v_booking.room_type_id
    and room_type.property_id = v_booking.property_id;
  if not found or v_rent is null or v_rent < 0 then
    raise exception 'The accommodation price is unavailable.';
  end if;

  if exists (
    select 1 from public.property_fees fee
    where fee.room_type_id = v_booking.room_type_id
      and fee.required
      and (fee.amount is null or fee.amount < 0)
  ) then
    raise exception 'A required accommodation fee is invalid.';
  end if;

  select coalesce(sum(fee.amount), 0),
    coalesce(
      jsonb_agg(
        jsonb_build_object('label', fee.label, 'amount_kobo', (fee.amount * 100)::bigint)
        order by fee.id
      ),
      '[]'::jsonb
    )
  into v_required_fees, v_fee_snapshot
  from public.property_fees fee
  where fee.room_type_id = v_booking.room_type_id and fee.required;

  v_amount_kobo := (v_rent + v_required_fees) * 100;
  if v_amount_kobo < 1 or v_amount_kobo > 9007199254740991
     or v_amount_kobo <> trunc(v_amount_kobo) then
    raise exception 'The accommodation total is invalid.';
  end if;

  insert into public.exact_room_payment_obligations (
    booking_id, amount_kobo, currency, fee_snapshot
  )
  values (
    v_booking.id,
    v_amount_kobo::bigint,
    'NGN',
    jsonb_build_array(
      jsonb_build_object('label', 'Annual rent', 'amount_kobo', (v_rent * 100)::bigint)
    ) || v_fee_snapshot
  )
  returning * into v_obligation;

  return v_obligation;
end;
$function$;

revoke all on function public.prepare_exact_room_payment_obligation(uuid)
from public, anon, authenticated, service_role;
grant execute on function public.prepare_exact_room_payment_obligation(uuid)
to authenticated;
