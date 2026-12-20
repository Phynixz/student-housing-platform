insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('application_documents','application_documents',false,900000,array['application/pdf','image/jpeg','image/png','image/webp']);

alter table public.application_documents
  drop constraint application_documents_category_check,
  drop constraint application_documents_mime_check,
  add constraint document_category check(category in ('passport_photo','enrolment','identity')),
  add constraint document_mime check(mime in ('image/jpeg','image/png','image/webp') or (category<>'passport_photo' and mime='application/pdf')),
  add column bucket text not null default 'application-documents',
  add column status text not null default 'pending_review' check(status in ('pending_review','approved','changes_requested','rejected')),
  add column feedback text,
  add column reviewed_at timestamptz,
  add column superseded_at timestamptz;
alter table public.application_documents alter column bucket set default 'application_documents';
with previous as (
 select id,row_number() over(partition by application_id,category order by created_at desc,id desc) as n
 from public.application_documents
)
update public.application_documents d set superseded_at=now() from previous p where p.id=d.id and p.n>1;
create unique index current_evidence on public.application_documents(application_id,category) where superseded_at is null;

-- Lock application before document so a reviewer cannot approve stale evidence.
create function public.attach_application_file(p_student uuid,p_application uuid,p_type uuid,p_session uuid,
 p_category text,p_path text,p_mime text) returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if split_part(p_path,'/',1)<>p_student::text or not exists(
   select 1 from storage.objects where bucket_id='application_documents' and name=p_path
 ) then return false; end if;
 if p_application is null then
   if p_category is distinct from 'passport_photo' then return false; end if;
   insert into public.accommodation_applications(student_id,property_id,room_type_id,session_id)
   select f.id,o.property_id,o.room_type_id,o.session_id from public.application_options o
   join public.profiles f on f.university_id=o.university_id and f.id=p_student and f.role='student'
   where o.room_type_id=p_type and o.session_id=p_session
   on conflict do nothing returning id into target;
   if target is null then return false; end if;
 else
   select id into target from public.accommodation_applications
   where id=p_application and student_id=p_student and status in ('submitted','changes_requested') for update;
   if not found then return false; end if;
   update public.application_documents set superseded_at=now()
   where application_id=target and category=p_category and superseded_at is null;
   update public.accommodation_applications set status='submitted',submitted_at=clock_timestamp(),reviewed_at=null where id=target;
 end if;
 insert into public.application_documents(application_id,object_path,mime,category) values(target,p_path,p_mime,p_category);
 return true;
end $$;

create function public.decide_evidence(p_application uuid,p_file uuid,p_version timestamptz,p_status text,p_feedback text)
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
 insert into public.account_notifications(recipient,message) values(student,initcap(replace(kind,'_',' '))||' review - '||replace(p_status,'_',' ')||'. See Application for feedback.');
 return true;
end $$;
revoke all on function public.attach_application_file(uuid,uuid,uuid,uuid,text,text,text),public.decide_evidence(uuid,uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.attach_application_file(uuid,uuid,uuid,uuid,text,text,text),public.decide_evidence(uuid,uuid,timestamptz,text,text) to service_role;
revoke execute on function public.resubmit_application(uuid,uuid,text,text,text) from service_role;
revoke insert,update on public.accommodation_applications, public.application_documents from service_role;

create function private.notify_booking_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status and new.status in ('expired','payment_pending','payment_failed','paid_awaiting_allocation','allocated','reconciliation_required') then
   insert into public.account_notifications(recipient,message)
   select new.student_user_id,p.name||' - booking '||replace(new.status,'_',' ')||'. See Bookings for details.'
   from public.properties p where p.id=new.property_id;
 end if;
 return new;
end $$;
create trigger booking_account_updates after update of status on public.room_reservations for each row execute function private.notify_booking_status();
