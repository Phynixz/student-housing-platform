create table public.admin_case_resolutions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid unique references public.reports on delete cascade,
  request_id uuid unique references public.support_requests on delete cascade,
  decision text not null check (decision in ('resolved','dismissed')),
  note text not null check (length(trim(note)) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(report_id, request_id) = 1)
);
alter table public.admin_case_resolutions enable row level security;
revoke all on public.admin_case_resolutions from public, anon, authenticated;
grant select, insert on public.admin_case_resolutions to service_role;

create function public.close_admin_case(p_kind text, p_id uuid, p_status text, p_note text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_kind = 'report' then
    update public.reports set status = p_status::public.report_status, updated_at = now()
    where id = p_id and status in ('open','reviewing');
    if not found then return false; end if;
    insert into public.admin_case_resolutions(report_id, decision, note) values (p_id, p_status, trim(p_note));
  elsif p_kind = 'support' then
    update public.support_requests set status = p_status
    where id = p_id and status in ('open','in_progress');
    if not found then return false; end if;
    insert into public.admin_case_resolutions(request_id, decision, note) values (p_id, p_status, trim(p_note));
  else
    return false;
  end if;
  return true;
end;
$$;
revoke all on function public.close_admin_case(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.close_admin_case(text,uuid,text,text) to service_role;

create function public.get_property_checkout_admin_queue(p_property_id uuid)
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
  where booking.property_id = p_property_id
  order by case when booking.status in ('payment_pending', 'reconciliation_required', 'paid_awaiting_allocation') then 0 else 1 end,
           checkout.created_at desc;
end;
$function$;
revoke all on function public.get_property_checkout_admin_queue(uuid) from public, anon, authenticated;
grant execute on function public.get_property_checkout_admin_queue(uuid) to service_role;
