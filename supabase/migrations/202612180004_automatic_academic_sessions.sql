-- Existing calendars are not opted in implicitly; newly configured calendars are.
alter table public.academic_sessions add column automatic boolean not null default false;
alter table public.academic_sessions alter column automatic set default true;

create function public.set_academic_session_automation(p_session_id uuid, p_automatic boolean)
returns uuid language plpgsql security definer set search_path = '' as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  if p_session_id is null or p_automatic is null then raise exception 'Choose a session and automation setting.'; end if;
  update public.academic_sessions set automatic = p_automatic where id = p_session_id and status <> 'archived';
  if not found then raise exception 'The session was not found or is archived.'; end if;
  return p_session_id;
end;
$function$;
revoke all on function public.set_academic_session_automation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_academic_session_automation(uuid, boolean) to service_role;

-- A deliberate manual closure also pauses automation for that session.
create or replace function public.set_academic_session_status(p_session_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $function$
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  if p_status is null or p_status not in ('open', 'closed') then raise exception 'Choose an open or closed session status.'; end if;
  update public.academic_sessions set status = p_status,
    automatic = case when p_status = 'closed' then false else automatic end
  where id = p_session_id and status <> 'archived';
  if not found then raise exception 'The session was not found or is archived.'; end if;
end;
$function$;
revoke all on function public.set_academic_session_status(uuid, text) from public, anon, authenticated;
grant execute on function public.set_academic_session_status(uuid, text) to service_role;

create function private.refresh_automatic_academic_sessions()
returns void language plpgsql security definer set search_path = '' as $function$
declare
  v_session public.academic_sessions%rowtype;
  v_next_start date;
  v_next_end date;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_name text;
begin
  -- Closed sessions stay closed; only scheduled drafts open automatically.
  update public.academic_sessions set status = 'closed'
  where automatic and status in ('open', 'draft') and ends_on <= v_today;
  update public.academic_sessions set status = 'open'
  where automatic and status = 'draft' and starts_on <= v_today and ends_on > v_today;

  for v_session in select * from public.academic_sessions
    where automatic and status in ('open', 'closed') and starts_on <= v_today
    order by university_id, starts_on, id
  loop
    -- Use the same calendar dates next year; do not create overlapping sessions.
    v_next_start := (v_session.starts_on + interval '1 year')::date;
    v_next_end := (v_session.ends_on + interval '1 year')::date;
    if v_next_start < v_session.ends_on or v_next_end <= v_next_start then continue; end if;
    perform 1 from public.universities where id = v_session.university_id for update;
    if exists (select 1 from public.academic_sessions s where s.university_id = v_session.university_id
      and daterange(s.starts_on, s.ends_on, '[)') && daterange(v_next_start, v_next_end, '[)')) then continue; end if;
    v_name := extract(year from v_next_start)::integer::text || '/' || extract(year from v_next_end)::integer::text;
    if exists (select 1 from public.academic_sessions s where s.university_id = v_session.university_id and s.name = v_name) then continue; end if;
    insert into public.academic_sessions (university_id, name, starts_on, ends_on, status, automatic)
    values (v_session.university_id, v_name, v_next_start, v_next_end, 'draft', true);
  end loop;
end;
$function$;
revoke all on function private.refresh_automatic_academic_sessions() from public, anon, authenticated, service_role;

-- Runs daily at 01:05 Lagos time, after the local calendar date has changed.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('decrown-academic-sessions', '5 0 * * *', 'select private.refresh_automatic_academic_sessions()');
