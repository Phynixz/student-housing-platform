-- Agency intake creates a real, landlord-owned draft. Details, photos, publication and
-- physical room registration keep their existing independent validation paths.
grant select,insert on public.universities to service_role;
grant select on public.providers,public.properties,public.room_reservations to service_role;
create function private.require_property_staff() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' or coalesce(length(trim(private.action_reason())),0) not between 5 and 500 then
  raise exception 'Staff confirmation and reason required';
 end if;
 perform 1 from public.agency_staff where email=private.agency_actor() and status='active' and not must_reset
  and role in ('manager','owner') for share;
 if not found then raise exception 'Property staff required';end if;
end $$;
revoke all on function private.require_property_staff() from public,anon,authenticated;

create function public.register_agency_property(p_provider uuid,p_university uuid,p_name text,p_area text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare prop uuid; landlord uuid; slug_base text;
begin
 perform private.require_property_staff();
 if coalesce(length(trim(p_name)),0) not between 3 and 120 or coalesce(length(trim(p_area)),0) not between 2 and 160
  or coalesce(length(p_description),0)>4000 then raise exception 'Check the property details';end if;
 select profile_id into strict landlord from public.providers where id=p_provider and verification_status='verified'
  and provider_type in ('landlord','property_manager') for update;
 if exists(select from public.properties where provider_id=p_provider and university_id=p_university and
   lower(trim(name))=lower(trim(p_name)) and lower(trim(area))=lower(trim(p_area))) then raise exception 'Property already registered';end if;
 slug_base:=trim(both '-' from regexp_replace(lower(p_name),'[^a-z0-9]+','-','g'));
 insert into public.properties(provider_id,university_id,name,slug,description,area,verification_status,publication_status)
 values(p_provider,p_university,trim(p_name),coalesce(nullif(slug_base,''),'property')||'-'||left(gen_random_uuid()::text,8),
  coalesce(trim(p_description),''),trim(p_area),'unverified','draft') returning id into prop;
 insert into public.property_detail_submissions(provider_id,property_id,description)
 values(p_provider,prop,coalesce(trim(p_description),''));
 insert into public.account_notifications(recipient,message,topic,record_id,property_id)
 values(landlord,'The agency registered '||trim(p_name)||'. Complete the details and upload photographs for review.','details',prop,prop);
 return prop;
end $$;
revoke all on function public.register_agency_property(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.register_agency_property(uuid,uuid,text,text,text) to service_role;

create function public.update_institution(p_id uuid,p_name text,p_city text,p_state text,p_previous jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.universities;
begin
 perform private.require_property_staff();
 select * into strict prior from public.universities where id=p_id for update;
 if p_previous is distinct from jsonb_build_object('name',prior.name,'city',prior.city,'state',prior.state)
  then raise exception 'Refresh the institution';end if;
 if coalesce(length(trim(p_name)),0) not between 1 and 120 or coalesce(length(trim(p_city)),0) not between 1 and 120
  or coalesce(length(trim(p_state)),0) not between 1 and 120 then raise exception 'Invalid institution';end if;
 if exists(select from public.universities where id<>p_id and lower(name)=lower(trim(p_name)) and lower(city)=lower(trim(p_city)) and lower(state)=lower(trim(p_state)))
 then raise exception 'Check for a duplicate institution';end if;
 update public.universities set name=trim(p_name),city=trim(p_city),state=trim(p_state) where id=p_id;
 return p_id;
end $$;
revoke all on function public.update_institution(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.update_institution(uuid,text,text,text,jsonb) to service_role;

-- A landlord can identify a confirmed stay when asking for help. This is context only.
alter table public.portal_requests add column intervention_booking_id uuid references public.room_reservations,
 add constraint intervention_only check(intervention_booking_id is null or (kind='correction' and booking_id is null));
create unique index one_pending_intervention on public.portal_requests(intervention_booking_id)
 where intervention_booking_id is not null and status='pending';
create function private.validate_intervention() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.stay_directory d join public.properties p on p.id=d.property_id
   join public.providers v on v.id=p.provider_id where v.profile_id=new.requester and d.id=new.intervention_booking_id
    and d.property_id=new.property_id and d.confirmed)
 then raise exception 'Choose a confirmed booking for your property';end if;
 return new;
end $$;
create trigger validate_intervention before insert on public.portal_requests for each row when(new.intervention_booking_id is not null)
 execute function private.validate_intervention();

create function private.notify_publication_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.agency_notifications(queue,summary,topic,record_id,property_id)
 select 'reviews','Details approved · Review publication for '||p.name,'property_detail_submissions',new.id,p.id
 from public.properties p where p.id=new.property_id;
 return new;
end $$;
create trigger publication_ready after update of status on public.property_detail_submissions for each row
 when(new.status='approved' and old.status is distinct from new.status) execute function private.notify_publication_review();

create function private.checkout_uncertain_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.agency_notifications(queue,summary,topic,record_id)
 values('payments','Checkout initialization uncertain · '||new.reference,'checkout',new.reference);
 return new;
end $$;
create trigger notify_uncertain_checkout after update of initialization_status on public.exact_room_checkouts for each row
 when(new.initialization_status='uncertain' and old.initialization_status is distinct from new.initialization_status)
 execute function private.checkout_uncertain_notice();
