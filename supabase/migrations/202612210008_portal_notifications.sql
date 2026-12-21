-- Use the existing inbox rows for delivery and the existing staff receipts for per-user state.
alter table public.account_notifications add column read_at timestamptz,
 add column topic text, add column record_id uuid, add column property_id uuid;
alter table public.agency_notifications add column topic text, add column property_id uuid;
create index account_unread on public.account_notifications(recipient,id desc) where read_at is null;
create index agency_by_queue on public.agency_notifications(queue,id desc);
grant delete on public.agency_acknowledgments to service_role;
create function public.read_account_notice(p_id bigint,p_read boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update public.account_notifications set read_at=case when p_read then coalesce(read_at,clock_timestamp()) end
 where id=p_id and recipient=auth.uid();
 return found;
end $$;
revoke all on function public.read_account_notice(bigint,boolean) from public,anon;
grant execute on function public.read_account_notice(bigint,boolean) to authenticated;

-- Confirmation is emitted only after Supabase has actually confirmed the address.
create unique index one_account_confirmation on public.account_notifications(recipient) where topic='confirmation';
create function private.account_confirmed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from auth.users u join public.profiles p on p.id=u.id where u.id=new.id and u.email_confirmed_at is not null) then
  insert into public.account_notifications(recipient,topic,record_id,message)
  values(new.id,'confirmation',new.id,'Your email address has been confirmed. Review your profile details.') on conflict do nothing;
 end if;
 return new;
end $$;
create trigger confirmed_profile after insert on public.profiles for each row execute function private.account_confirmed();
create trigger confirmed_address after update of email_confirmed_at on auth.users for each row
 when (old.email_confirmed_at is null and new.email_confirmed_at is not null) execute function private.account_confirmed();

create or replace function private.notify_booking_status() returns trigger language plpgsql security definer set search_path='' as $$
declare title text; landlord uuid; room text; body text;
begin
 if tg_op='UPDATE' and new.status is not distinct from old.status then return new;end if;
 select p.name,v.profile_id,r.room_code into title,landlord,room from public.properties p
 join public.providers v on v.id=p.provider_id join public.property_rooms r on r.id=new.property_room_id
 where p.id=new.property_id;
 body:=case new.status
  when 'held' then 'Room held. Complete checkout before the hold expires.'
  when 'payment_pending' then 'Payment pending. Your room is protected during verification.'
  when 'paid_awaiting_allocation' then 'Payment verified. Room allocation is in progress.'
  when 'payment_failed' then 'Payment failed. Check room availability before trying again.'
  when 'reconciliation_required' then 'Payment verification needs agency review. Do not pay again.'
  when 'expired' then 'Your unpaid room hold expired.'
  when 'cancelled' then 'The agency cancelled the booking.'
  when 'allocated' then 'Booking confirmed. Your selected room is allocated.'
 end;
 if body is not null and not (new.status='cancelled' and exists(select from public.cancellation_decisions where booking_id=new.id and decision='approved')) then
  insert into public.account_notifications(recipient,message,topic,record_id,property_id)
  values(new.student_user_id,concat(title,' · Room ',room,' · ',body),'booking',new.id,new.property_id);
 end if;
 if landlord is not null and (new.status='allocated' or (new.status='cancelled' and old.status='allocated')) then
  insert into public.account_notifications(recipient,message,topic,record_id,property_id)
  values(landlord,concat(title,' · Room ',room,case when new.status='allocated' then ' has a confirmed booking.' else ' has been released by the agency.' end),
    case when new.status='allocated' then 'occupant' else 'occupancy' end,new.id,new.property_id);
 end if;
 return new;
end $$;
create trigger notify_new_hold after insert on public.room_reservations for each row
 when (new.status='held') execute function private.notify_booking_status();

create function private.date_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.account_notifications(recipient,message,topic,record_id,property_id)
 select b.student_user_id,p.name||' · Agency-confirmed check-in is '||to_char(new.check_in,'DD Mon YYYY')||'.','booking',b.id,b.property_id
 from public.room_reservations b join public.properties p on p.id=b.property_id where b.id=new.booking_id;
 return new;
end $$;
create trigger confirmed_date_notification after insert on public.booking_check_ins for each row execute function private.date_notice();

create function private.listing_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare prop uuid; body text; notice_topic text;
begin
 if tg_table_name='property_detail_submissions' then
  if tg_op='UPDATE' and old.status=new.status then return new;end if;
  prop:=new.property_id;notice_topic:='details';
  body:=case new.status when 'pending_review' then 'Property details received for agency review.'
    when 'changes_requested' then 'The agency requested corrections. Review the feedback and resubmit.'
    when 'approved' then 'Property details approved. Listing publication is a separate decision.'
    when 'rejected' then 'Property details rejected. Review the agency feedback.' end;
 else
  if tg_op='UPDATE' and old.publication_status=new.publication_status then return new;end if;
  prop:=new.id;notice_topic:='listing';
  body:=case new.publication_status when 'pending_review' then null
    when 'published' then 'The agency published your listing.'
    when 'rejected' then 'Listing returned by the agency. Review the feedback.'
    when 'archived' then 'The agency archived this listing.' end;
 end if;
 if body is not null then
  insert into public.account_notifications(recipient,message,topic,record_id,property_id)
  select v.profile_id,p.name||' · '||body,notice_topic,new.id,prop from public.properties p join public.providers v on v.id=p.provider_id where p.id=prop;
 end if;
 return new;
end $$;
create trigger submission_notice after insert or update of status on public.property_detail_submissions for each row execute function private.listing_notice();
create trigger listing_notice after insert or update of publication_status on public.properties for each row execute function private.listing_notice();

create function private.settlement_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='difference' then
  insert into public.agency_notifications(queue,topic,record_id,summary,property_id)
  values('payments','ledger',new.id,concat(upper(new.mode),' · ',new.recipient,' settlement discrepancy · ',new.reference),new.property_id);
 end if;
 if new.mode='test' and new.recipient='landlord' then
  insert into public.account_notifications(recipient,message,topic,record_id,property_id)
  select profile_id,'Simulated settlement recorded for '||new.reference||'. No funds moved.','statement',new.booking_id,new.property_id
  from public.providers where id=new.provider_id;
 end if;
 return new;
end $$;
create trigger settlement_alert after insert on public.financial_transactions for each row when (new.kind='settlement') execute function private.settlement_notice();

create function private.payout_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.account_notifications(recipient,message,topic,record_id,property_id)
 select profile_id,'A settlement entry was recorded. Check your statement for '||new.evidence_reference||'.','payout',new.id,new.property_id
 from public.providers where id=new.provider_id;
 return new;
end $$;
create trigger payout_alert after insert on public.provider_ledger for each row when(new.kind='settlement') execute function private.payout_notice();

create function private.security_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.agency_notifications(queue,topic,record_id,summary)
 values('activity','security',new.record_id,'Security · '||replace(new.action,'_',' ')||' · '||replace(new.entity,'_',' '));
 return new;
end $$;
create trigger security_alert after insert on public.audit_events for each row
 when(new.action in ('access_denied','suspended_login','role_changed','disabled','reset_required')
 or (new.entity='staff_login' and new.result='failure')) execute function private.security_notice();

create unique index one_allocation_exception on public.agency_notifications(record_id) where topic='allocation';
create function public.report_allocation_exception(p_booking uuid) returns void
language sql security definer set search_path='' as $$
 insert into public.agency_notifications(queue,topic,record_id,summary,property_id)
 select 'payments','allocation',b.id,'Verified payment awaiting allocation · '||p.name,b.property_id
 from public.room_reservations b join public.properties p on p.id=b.property_id
 where b.id=p_booking and b.status='paid_awaiting_allocation' on conflict do nothing
$$;
revoke all on function public.report_allocation_exception(uuid) from public,anon,authenticated;
grant execute on function public.report_allocation_exception(uuid) to service_role;

create or replace function private.capture_workspace_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
  row_data jsonb := coalesce(to_jsonb(new),to_jsonb(old));
  key_value text := coalesce(row_data->>'id',row_data->>'request_id',row_data->>'provider_id',row_data->>'property_room_id',row_data->>'notification_id');
  state text := coalesce(row_data->>'status',row_data->>'publication_status',row_data->>'operational_status',row_data->>'verification_status',row_data->>'decision',row_data->>'gateway_status');
  queue_name text;
  title text;
  provider_user uuid;
begin
  -- These tables already emit the detailed audit_change event. Keep their notifications.
  if tg_table_name not in ('properties','providers','property_detail_submissions','room_reservations','maintenance_requests') then
    begin
      insert into public.audit_events(actor,action,entity,record_id,detail)
        values(private.agency_actor(),lower(tg_op),tg_table_name,key_value,coalesce(state,row_data->>'staff'));
    exception when others then
      raise warning 'Audit insert failed in private.capture_workspace_event (SQLSTATE %)', sqlstate;
    end;
  end if;
  if tg_op='DELETE' then return old; end if;
  if tg_table_name='inspection_requests' and tg_op='UPDATE' and (to_jsonb(old)->>'status') is distinct from state then
    select p.profile_id, 'Inspection at ' || a.name || ' on ' || (row_data->>'preferred_date') || ' is ' || state || '.'
      into provider_user,title from public.properties a join public.providers p on p.id=a.provider_id
      where a.id=(row_data->>'property_id')::uuid;
    insert into public.account_notifications(recipient,message,topic,record_id,property_id)
      select distinct recipient,title,'inspection',new.id,new.property_id from unnest(array[provider_user,(row_data->>'student_user_id')::uuid]) recipient where recipient is not null;
  end if;
  if tg_op='INSERT' then
    queue_name := case tg_table_name
      when 'inspection_requests' then 'inspections'
      when 'reports' then 'operations' when 'support_requests' then 'operations'
      when 'maintenance_requests' then 'operations'
      when 'support_messages' then case when row_data->>'sender'='customer' then 'operations' end
      when 'providers' then 'reviews' end;
  end if;
  if tg_table_name='property_detail_submissions' and state='pending_review' and (to_jsonb(old)->>'status') is distinct from state and (to_jsonb(old)->>'publication_status') is distinct from state then queue_name:='reviews'; end if;
  if tg_table_name='accommodation_applications' and state='submitted' then queue_name:='applications'; end if;
  if tg_table_name='room_reservations' and (to_jsonb(old)->>'status') is distinct from state and state in ('reconciliation_required','payment_failed','expired') then queue_name:='payments'; end if;
  if queue_name is not null then
    insert into public.agency_notifications(queue,summary,record_id,topic,property_id)
      values(queue_name,replace(tg_table_name,'_',' ') || coalesce(' / ' || replace(state,'_',' '),''),
       case when tg_table_name='support_messages' then row_data->>'request_id' else key_value end,
       tg_table_name,(row_data->>'property_id')::uuid);
  end if;
  return new;
end $$;

create or replace function private.check_financial_case() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if not exists(select from public.room_reservations where id=new.booking_id and student_user_id=new.student_id) then
      raise exception 'Booking does not match student';
    end if;
    insert into public.agency_notifications(queue,summary,record_id,topic)
      values('payments',case when new.kind='cancellation' then 'Cancellation and refund review' else new.kind||' review' end,new.id,
      case when new.kind='cancellation' then 'cancellation' else 'financial_case' end);
  elsif old.status='closed' or new.status not in ('reviewing','closed') or new.feedback is null then
    raise exception 'Invalid case decision';
  elsif new.event_key is null then
    insert into public.account_notifications(recipient,message,topic,record_id) values(new.student_id,new.kind||' request / '||new.status||'. '||new.feedback,new.kind,new.id);
  end if;
  return new;
end $$;

create or replace function public.request_cancellation(p_booking uuid,p_cause text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare b public.room_reservations;actor text:=private.agency_actor(); ticket uuid;staff boolean;
begin
 if auth.role() is distinct from 'service_role' or p_cause is null or p_cause not in
  ('change_of_mind','defect','misrepresentation','breach','unavailable','landlord_failure','agency_failure')
  or coalesce(length(trim(p_reason)),0) not between 5 and 1500 then raise exception 'Invalid request';end if;
 select * into strict b from public.room_reservations where id=p_booking for update;
 staff:=exists(select from public.agency_staff where email=actor and status='active' and not must_reset and role in ('owner','finance'));
 if staff then perform private.require_finance();
 elsif actor is distinct from b.student_user_id::text or p_cause in ('landlord_failure','agency_failure')
   or not exists(select from public.profiles where id=b.student_user_id and role='student')
  then raise exception 'Student or agency required';end if;
 if b.status not in ('held','payment_pending','paid_awaiting_allocation','allocated','reconciliation_required')
   or (b.status='held' and b.hold_expires_at<=clock_timestamp())
   or exists(select from public.cancellation_decisions where booking_id=b.id and decision='approved')
  then raise exception 'Inactive booking';end if;
 insert into public.financial_cases(booking_id,student_id,kind,reason,cancellation_cause,submitted_by)
 values(b.id,b.student_user_id,'cancellation',trim(p_reason),p_cause,actor) returning id into ticket;
 insert into public.account_notifications(recipient,message,topic,record_id) values(b.student_user_id,
 'Cancellation review opened for booking '||left(b.id::text,8)||'. Your booking is unchanged pending a decision.','cancellation',ticket);
 insert into public.financial_transactions(event_key,reference,booking_id,student_id,property_id,provider_id,kind,status,recipient,
 expected_kobo,actual_kobo,processor,mode,related_id,evidence)
 select 'review/'||ticket,t.reference,t.booking_id,t.student_id,t.property_id,t.provider_id,'refund_requested','pending','student',
 null,null,'review',t.mode,t.id,ticket::text from public.financial_transactions t where t.booking_id=b.id and t.kind='payment_verified';
 return ticket;
end $$;

create or replace function private.guard_portal_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.booking_id is null then
     if not exists(select from public.properties p join public.providers v on v.id=p.provider_id where p.id=new.property_id and v.profile_id=new.requester and v.provider_type in ('landlord','property_manager')) then raise exception 'Wrong provider'; end if;
   elsif not exists(select from public.stay_directory where id=new.booking_id and property_id=new.property_id and student_user_id=new.requester and confirmed and session_ends_on>current_date and (new.kind='renewal' or session_starts_on<=current_date)) then raise exception 'No eligible stay'; end if;
   insert into public.agency_notifications(queue,summary,record_id,topic,property_id)
   values('properties',case when new.kind='correction' then 'Property problem or agency intervention' else replace(new.kind,'_',' ')||' request' end,new.id,'portal_request',new.property_id);
 elsif old.status='pending' and new.status<>'pending' then
   insert into public.account_notifications(recipient,message,topic,record_id,property_id) values(new.requester,replace(new.kind,'_',' ')||' request '||new.status||'. '||new.feedback,'portal_request',new.id,new.property_id);
 else raise exception 'Request already decided'; end if;
 return new;
end $$;

create or replace function private.guard_publication() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.audience='student' then
   select student_user_id into new.recipient from public.stay_directory where id=new.booking_id and property_id=new.property_id and confirmed;
 else
   select v.profile_id into new.recipient from public.properties p join public.providers v on v.id=p.provider_id where p.id=new.property_id and v.provider_type in ('landlord','property_manager');
 end if;
 if new.recipient is null then raise exception 'Missing publication recipient'; end if;
 insert into public.account_notifications(recipient,message,topic,record_id,property_id) values(new.recipient,'New agency document - '||new.title,'document',new.id,new.property_id);
 return new;
end $$;

create or replace function private.notify_hold_deadline() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.summary='Hold deadline passed' and new.queue='payments' then
   insert into public.account_notifications(recipient,message,topic,record_id)
   select b.student_user_id,p.name||' - your unpaid hold reached its deadline. Check Bookings for current availability.','booking',b.id
   from public.room_reservations b join public.properties p on p.id=b.property_id
   where b.id=new.record_id::uuid and b.status='held' and b.payment_started_at is null;
 end if;
 return new;
end $$;

create or replace function public.decide_evidence(p_application uuid,p_file uuid,p_version timestamptz,p_status text,p_feedback text)
returns boolean language plpgsql security definer set search_path='' as $$
declare student uuid; kind text;
begin
 if length(trim(coalesce(p_feedback,''))) not between 1 and 1000 then return false; end if;
 select student_id into student from public.accommodation_applications
 where id=p_application and status='submitted' and submitted_at=p_version for update;
 if not found then return false; end if;
 if p_file is not null then
   if p_status not in ('approved','changes_requested','rejected') then return false; end if;
   update public.application_documents set status=p_status,feedback=p_feedback,reviewed_at=now()
   where id=p_file and application_id=p_application and superseded_at is null and status='pending_review'
   returning category into kind;
   if not found then return false; end if;
   if p_status<>'approved' then
     update public.accommodation_applications set status='changes_requested',feedback=p_feedback,reviewed_at=now() where id=p_application;
   end if;
 else
   if p_status not in ('eligible','ineligible','changes_requested') then return false; end if;
   if p_status='eligible' and (
     not exists(select from public.application_documents where application_id=p_application and superseded_at is null and category='passport_photo' and status='approved')
     or exists(select from public.application_documents where application_id=p_application and superseded_at is null and status<>'approved')
   ) then return false; end if;
   update public.accommodation_applications set status=p_status,feedback=p_feedback,reviewed_at=now() where id=p_application;
   kind:='application';
 end if;
 insert into public.account_notifications(recipient,message,topic,record_id) values(student,initcap(replace(kind,'_',' '))||' review - '||replace(p_status,'_',' ')||'. See Application for feedback.','application',p_application);
 return true;
end $$;

-- Publication may pass through pending_review and published in the same transaction.
-- Only send a pending-review alert if staff can actually act on it at commit.
create function private.notify_pending_listing() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.publication_status=new.publication_status then return new;end if;
 if exists(select from public.properties where id=new.id and publication_status='pending_review') then
   insert into public.agency_notifications(queue,topic,summary,record_id,property_id)
   values('reviews','properties','Listing review · '||new.name,new.id,new.id);
   insert into public.account_notifications(recipient,topic,message,record_id,property_id)
   select profile_id,'listing',new.name||' · Listing submitted for publication review.',new.id,new.id
   from public.providers where id=new.provider_id;
 end if;
 return new;
end $$;
create constraint trigger pending_listing_notice after insert or update on public.properties
 deferrable initially deferred for each row when(new.publication_status='pending_review')
 execute function private.notify_pending_listing();
