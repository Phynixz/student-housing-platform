-- Agency description edits are recorded separately from landlord submissions.
create table public.property_description_edits (
  id bigint generated always as identity primary key,
  property_id uuid not null references public.properties(id) on delete restrict,
  actor_email text not null,
  previous_description text not null,
  new_description text not null,
  created_at timestamptz not null default now()
);
alter table public.property_description_edits enable row level security;
revoke all on public.property_description_edits from public, anon, authenticated;

create function public.admin_update_property_description(
  p_property_id uuid, p_expected_description text, p_description text, p_actor_email text
) returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare v_previous text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;
  if p_property_id is null or p_description is null or char_length(p_description) > 4000
     or p_expected_description is null or length(coalesce(p_actor_email, '')) not between 3 and 254 then
    raise exception 'Invalid description update.';
  end if;
  select description into v_previous from public.properties where id = p_property_id for update;
  if not found then raise exception 'Property not found.'; end if;
  if v_previous is distinct from p_expected_description then raise exception 'Property description has changed.'; end if;
  if exists (select 1 from public.property_detail_submissions where property_id = p_property_id and status in ('draft', 'pending_review', 'changes_requested')) then
    raise exception 'An active landlord submission must be resolved first.';
  end if;
  if v_previous is distinct from p_description then
    update public.properties set description = p_description where id = p_property_id;
    insert into public.property_description_edits(property_id, actor_email, previous_description, new_description)
    values (p_property_id, p_actor_email, v_previous, p_description);
  end if;
  return p_property_id;
end;
$function$;
revoke all on function public.admin_update_property_description(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_property_description(uuid, text, text, text) to service_role;
