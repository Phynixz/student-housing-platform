-- Allow agency staff to correct a calendar without changing existing bookings.
create function public.update_academic_session_dates(
  p_session_id uuid, p_expected_starts_on date, p_expected_ends_on date,
  p_starts_on date, p_ends_on date
) returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare v_session public.academic_sessions%rowtype;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;
  if p_session_id is null or p_expected_starts_on is null or p_expected_ends_on is null
     or p_starts_on is null or p_ends_on is null or p_ends_on <= p_starts_on then
    raise exception 'Provide valid start and end dates.';
  end if;
  select * into v_session from public.academic_sessions where id = p_session_id for update;
  if not found or v_session.status = 'archived' then raise exception 'The session was not found or is archived.'; end if;
  if v_session.starts_on is distinct from p_expected_starts_on or v_session.ends_on is distinct from p_expected_ends_on then
    raise exception 'Academic session dates have changed. Refresh and try again.';
  end if;
  update public.academic_sessions set starts_on = p_starts_on, ends_on = p_ends_on where id = p_session_id;
  return p_session_id;
end;
$function$;
revoke all on function public.update_academic_session_dates(uuid, date, date, date, date) from public, anon, authenticated;
grant execute on function public.update_academic_session_dates(uuid, date, date, date, date) to service_role;
