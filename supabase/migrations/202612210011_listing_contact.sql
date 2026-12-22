-- This flag records server-side numbering-plan validation, never proof of ownership.
-- Existing accounts retain their original contact until they save it in Settings.
alter table public.profiles add column listing_phone_validated boolean not null default false;
alter table public.profiles add constraint listing_phone_format check (
 not listing_phone_validated or (phone is not null and phone ~ '^\+[1-9][0-9]{6,14}$')
);
revoke update(listing_phone_validated),insert(listing_phone_validated)
 on public.profiles from public,anon,authenticated;

create function private.invalidate_contact_format() returns trigger
language plpgsql set search_path='' as $$
begin
 if current_user in ('anon','authenticated') then
   if tg_op='INSERT' or old.phone is distinct from new.phone then
     new.listing_phone_validated:=false;
   elsif old.listing_phone_validated is distinct from new.listing_phone_validated then
     raise exception 'Use landlord settings to validate the contact number.';
   end if;
 end if;
 return new;
end $$;
create trigger guard_contact_format before insert or update of phone,listing_phone_validated on public.profiles
for each row execute function private.invalidate_contact_format();

-- The trusted action takes the identity from the authenticated session. Keep the
-- profile and provider writes atomic so onboarding cannot leave a partial record.
create function public.save_landlord_contact(p_user uuid,p_phone text,p_name text,p_onboard boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_provider uuid; v_role public.app_role;
begin
 if auth.role() is distinct from 'service_role' or p_onboard is null
    or coalesce(p_phone,'') !~ '^\+[1-9][0-9]{6,14}$'
    or coalesce(length(trim(p_name)),0) not between 2 and 120 then
   raise exception 'Valid landlord contact required.';
 end if;
 select role into strict v_role from public.profiles where id=p_user for update;
 if p_onboard then
   if v_role not in ('student','provider') or exists(select from public.providers where profile_id=p_user)
   then raise exception 'Account already configured.'; end if;
   insert into public.providers(profile_id,provider_type,display_name)
   values(p_user,'landlord',trim(p_name)) returning id into v_provider;
 else
   select id into strict v_provider from public.providers where profile_id=p_user
    and provider_type in ('landlord','property_manager') and v_role='provider';
 end if;
 update public.profiles set phone=p_phone,listing_phone_validated=true,
   full_name=case when p_onboard then full_name else trim(p_name) end where id=p_user;
 return v_provider;
end $$;
revoke all on function public.save_landlord_contact(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.save_landlord_contact(uuid,text,text,boolean) to service_role;

-- Also covers direct REST updates, inserts, and the existing SECURITY DEFINER submission RPC.
create function private.require_listing_contact() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.providers v join public.profiles f on f.id=v.profile_id
 where v.id=new.provider_id and f.listing_phone_validated and f.phone is not null
 for share of f;
 if not found then raise exception 'Save a valid landlord phone number in Account settings before submitting.'; end if;
 return new;
end $$;
create trigger require_listing_contact before insert or update of publication_status,provider_id on public.properties
 for each row when (new.publication_status='pending_review') execute function private.require_listing_contact();
create trigger require_submission_contact before insert or update of status,provider_id on public.property_detail_submissions
 for each row when (new.status='pending_review') execute function private.require_listing_contact();
revoke all on function private.require_listing_contact(),private.invalidate_contact_format() from public,anon,authenticated;
