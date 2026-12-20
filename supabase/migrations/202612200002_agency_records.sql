-- All internal records are server-only. Customer-facing messages have separate policies.
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor text not null, action text not null, entity text not null, record_id text not null,
  detail text, created_at timestamptz not null default now()
);
create index audit_events_record on public.audit_events(entity, record_id, id desc);

create table public.agency_notifications (
  id bigint generated always as identity primary key,
  queue text not null, summary text not null, record_id text not null,
  created_at timestamptz not null default now()
);
create table public.agency_acknowledgments (
  notification_id bigint references public.agency_notifications on delete cascade,
  staff text not null, created_at timestamptz not null default now(),
  primary key(notification_id, staff)
);
create table public.account_notifications (
  id bigint generated always as identity primary key,
  recipient uuid not null references public.profiles on delete cascade,
  message text not null, created_at timestamptz not null default now()
);
create index account_notifications_recipient on public.account_notifications(recipient, id desc);

create table public.support_assignments (
  request_id uuid primary key references public.support_requests on delete cascade,
  staff text not null
);
create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests on delete cascade,
  sender text not null check(sender in ('customer','agency')),
  message text not null check(length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index support_messages_thread on public.support_messages(request_id,created_at);

create table public.accommodation_applications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles,
  property_id uuid not null references public.properties,
  room_type_id uuid not null references public.room_types,
  session_id uuid not null references public.academic_sessions,
  status text not null default 'submitted' check(status in ('submitted','eligible','ineligible','changes_requested')),
  feedback text, reviewed_at timestamptz, submitted_at timestamptz not null default now(),
  unique(student_id,room_type_id,session_id)
);
create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.accommodation_applications,
  object_path text unique not null,
  category text not null check(category in ('enrolment','identity')),
  mime text not null check(mime in ('application/pdf','image/jpeg','image/png')),
  created_at timestamptz not null default now()
);

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.room_reservations,
  issue text not null check(length(trim(issue)) between 5 and 1500),
  status text not null default 'reported' check(status in ('reported','assessed','in_progress','completed')),
  assigned_to text, progress text, created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['audit_events','agency_notifications','agency_acknowledgments','account_notifications',
    'support_assignments','support_messages','accommodation_applications','application_documents','maintenance_requests']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
    execute format('grant select,insert on public.%I to service_role',t);
  end loop;
end $$;
grant update on public.support_assignments,public.accommodation_applications,public.maintenance_requests to service_role;
grant select on public.support_messages,public.account_notifications to authenticated;
create policy own_messages on public.support_messages for select to authenticated using (
  exists(select from public.support_requests r where r.id=request_id and r.user_id=auth.uid())
);
create policy own_notifications on public.account_notifications for select to authenticated using (recipient=auth.uid());

create function private.agency_actor() returns text language sql stable set search_path='' as $$
  select case when auth.role()='service_role' then
    coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'x-agency-actor','service')
    else coalesce(auth.uid()::text,'system') end
$$;

alter table public.properties add column submitted_at timestamptz, add column reviewed_at timestamptz;
create function private.track_listing_dates() returns trigger language plpgsql set search_path='' as $$
begin
  new.submitted_at := old.submitted_at;
  new.reviewed_at := old.reviewed_at;
  if new.publication_status is distinct from old.publication_status then
    if new.publication_status='pending_review' then
      new.submitted_at := now();
      new.reviewed_at := null;
    elsif old.publication_status='pending_review' then new.reviewed_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger zz_listing_dates before insert or update on public.properties
for each row execute function private.track_listing_dates();

-- Some deployments have this additional provider update guard attached.
create or replace function private.guard_provider_property_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if auth.role()='service_role' and current_setting('app.archive_listing',true)='on'
     and old.publication_status='published' and new.publication_status='archived'
     and new.published_at is null
     and (to_jsonb(old)-array['publication_status','published_at','updated_at'])
       = (to_jsonb(new)-array['publication_status','published_at','updated_at']) then
    return new;
  end if;
  if (select private.is_admin()) then
    return new;
  end if;

  if coalesce((select auth.role()), '') = 'service_role'
     and current_setting('app.listing_review', true) = 'on'
     and old.publication_status = 'pending_review'::public.publication_status
     and (pg_catalog.to_jsonb(new) - array['publication_status', 'verification_status', 'published_at', 'updated_at'])
       = (pg_catalog.to_jsonb(old) - array['publication_status', 'verification_status', 'published_at', 'updated_at'])
     and (
       (new.publication_status = 'published'::public.publication_status
        and new.verification_status = 'verified'::public.verification_status
        and new.published_at is not null)
       or
       (new.publication_status = 'rejected'::public.publication_status
        and new.verification_status = 'rejected'::public.verification_status
        and new.published_at is null)
     ) then
    return new;
  end if;

  if old.provider_id is distinct from new.provider_id then
    raise exception 'Property ownership cannot be changed.';
  end if;

  if old.publication_status not in (
    'draft'::public.publication_status,
    'rejected'::public.publication_status
  ) then
    raise exception 'This property is locked for full editing.';
  end if;

  if new.publication_status not in (
    old.publication_status,
    'pending_review'::public.publication_status
  ) then
    raise exception 'Invalid property publication status change.';
  end if;

  if new.publication_status = 'pending_review'::public.publication_status then
    if new.verification_status <> 'pending'::public.verification_status then
      raise exception 'Submitted properties must be pending verification.';
    end if;
  elsif new.verification_status is distinct from old.verification_status then
    raise exception 'Verification status cannot be changed directly.';
  end if;

  if new.published_at is distinct from old.published_at then
    raise exception 'Published timestamp cannot be changed directly.';
  end if;

  return new;
end;
$function$;

create function public.disable_listing(p_id uuid,p_version timestamptz,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.role() is distinct from 'service_role' or private.agency_actor()='service'
    or length(trim(coalesce(p_reason,''))) not between 1 and 1000 then raise exception 'Invalid archive request'; end if;
  perform set_config('app.archive_listing','on',true);
  update public.properties set publication_status='archived', published_at=null
    where id=p_id and publication_status='published' and updated_at=p_version;
  if not found then return false; end if;
  insert into public.audit_events(actor,action,entity,record_id,detail)
    values(private.agency_actor(),'archive','properties',p_id,trim(p_reason));
  return true;
end $$;
revoke all on function public.disable_listing(uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.disable_listing(uuid,timestamptz,text) to service_role;

create function private.capture_workspace_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
  row_data jsonb := coalesce(to_jsonb(new),to_jsonb(old));
  key_value text := coalesce(row_data->>'id',row_data->>'request_id',row_data->>'provider_id',row_data->>'property_room_id',row_data->>'notification_id');
  state text := coalesce(row_data->>'status',row_data->>'publication_status',row_data->>'operational_status',row_data->>'verification_status',row_data->>'decision',row_data->>'gateway_status');
  queue_name text;
  title text;
  provider_user uuid;
begin
  insert into public.audit_events(actor,action,entity,record_id,detail)
    values(private.agency_actor(),lower(tg_op),tg_table_name,key_value,coalesce(state,row_data->>'staff'));
  if tg_op='DELETE' then return old; end if;
  if tg_table_name='inspection_requests' and tg_op='UPDATE' and (to_jsonb(old)->>'status') is distinct from state then
    select p.profile_id, 'Inspection at ' || a.name || ' on ' || (row_data->>'preferred_date') || ' is ' || state || '.'
      into provider_user,title from public.properties a join public.providers p on p.id=a.provider_id
      where a.id=(row_data->>'property_id')::uuid;
    insert into public.account_notifications(recipient,message)
      select distinct recipient,title from unnest(array[provider_user,(row_data->>'student_user_id')::uuid]) recipient where recipient is not null;
  end if;
  if tg_op='INSERT' then
    queue_name := case tg_table_name
      when 'inspection_requests' then 'inspections'
      when 'reports' then 'operations' when 'support_requests' then 'operations'
      when 'maintenance_requests' then 'operations'
      when 'support_messages' then case when row_data->>'sender'='customer' then 'operations' end
      when 'providers' then 'reviews' end;
  end if;
  if tg_table_name in ('properties','property_detail_submissions') and state='pending_review' and (to_jsonb(old)->>'status') is distinct from state and (to_jsonb(old)->>'publication_status') is distinct from state then queue_name:='reviews'; end if;
  if tg_table_name='accommodation_applications' and state='submitted' then queue_name:='applications'; end if;
  if tg_table_name='room_reservations' and state in ('reconciliation_required','payment_failed','expired') then queue_name:='payments'; end if;
  if queue_name is not null then
    insert into public.agency_notifications(queue,summary,record_id)
      values(queue_name,replace(tg_table_name,'_',' ') || coalesce(' / ' || replace(state,'_',' '),''),key_value);
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['academic_sessions','property_rooms','property_room_features','properties','providers',
    'property_detail_submissions','reports','support_requests','support_messages','support_assignments',
    'admin_case_resolutions','inspection_requests','room_reservations','room_allocations','exact_room_checkouts',
    'tenant_booking_payment_attempts','provider_payment_accounts','accommodation_applications','application_documents',
    'maintenance_requests','agency_acknowledgments']
  loop
    if to_regclass('public.'||t) is not null then
      execute format('create trigger workspace_audit after insert or update or delete on public.%I for each row execute function private.capture_workspace_event()',t);
    end if;
  end loop;
end $$;

create function private.check_open_support() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.support_requests where id=new.request_id and status in ('open','in_progress') for update;
  if not found then raise exception 'Closed request'; end if;
  return new;
end $$;
create trigger open_support before insert on public.support_messages for each row execute function private.check_open_support();
create trigger open_assignment before insert or update on public.support_assignments for each row execute function private.check_open_support();
