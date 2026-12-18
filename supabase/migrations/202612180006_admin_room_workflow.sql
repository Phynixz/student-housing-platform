-- Keep the landlord's original proposal intact while recording the agency's
-- confirmed room list separately. No existing inventory is changed here.
alter table public.property_detail_submissions add column admin_room_codes jsonb;
alter table public.property_detail_submissions add constraint admin_room_codes_array
  check (admin_room_codes is null or jsonb_typeof(admin_room_codes) = 'array');

create table public.property_room_proposal_edits (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.property_detail_submissions(id) on delete restrict,
  actor_email text not null,
  previous_codes jsonb,
  new_codes jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.property_room_proposal_edits enable row level security;
revoke all on public.property_room_proposal_edits from public, anon, authenticated;

create function public.set_admin_room_proposal(p_submission_id uuid, p_expected jsonb, p_codes jsonb, p_actor_email text)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare v_submission public.property_detail_submissions%rowtype; v_code jsonb; v_seen text[] := array[]::text[];
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  if p_submission_id is null or jsonb_typeof(p_codes) is distinct from 'array' or jsonb_array_length(p_codes) > 500
     or length(coalesce(p_actor_email, '')) not between 3 and 254 then raise exception 'Provide a valid room list.'; end if;
  for v_code in select value from jsonb_array_elements(p_codes) loop
    if jsonb_typeof(v_code) <> 'string' or length(v_code #>> '{}') not between 1 and 80
       or (v_code #>> '{}') <> btrim(v_code #>> '{}') or lower(v_code #>> '{}') = any(v_seen) then
      raise exception 'Room names must be unique and between 1 and 80 characters.';
    end if;
    v_seen := array_append(v_seen, lower(v_code #>> '{}'));
  end loop;
  select * into v_submission from public.property_detail_submissions where id=p_submission_id for update;
  if not found or v_submission.status not in ('pending_review', 'approved') then raise exception 'This submission is no longer available for review.'; end if;
  if exists (select 1 from public.property_detail_submissions d where d.property_id=v_submission.property_id
    and (d.updated_at, d.id) > (v_submission.updated_at, v_submission.id)) then raise exception 'A newer submission must be reviewed.'; end if;
  if v_submission.admin_room_codes is distinct from p_expected then raise exception 'The room list has changed. Refresh and try again.'; end if;
  if v_submission.admin_room_codes is distinct from p_codes then
    update public.property_detail_submissions set admin_room_codes=p_codes where id=p_submission_id;
    insert into public.property_room_proposal_edits(submission_id,actor_email,previous_codes,new_codes)
      values(p_submission_id,p_actor_email,v_submission.admin_room_codes,p_codes);
  end if;
  return p_submission_id;
end;
$function$;
revoke all on function public.set_admin_room_proposal(uuid,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.set_admin_room_proposal(uuid,jsonb,jsonb,text) to service_role;

create function public.rename_property_room(p_room_id uuid, p_expected_code text, p_code text)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare v_room public.property_rooms%rowtype;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  if p_room_id is null or p_code is null or p_code <> btrim(p_code) or length(p_code) not between 1 and 80 then raise exception 'Provide a valid room name.'; end if;
  select * into v_room from public.property_rooms where id=p_room_id for update;
  if not found then raise exception 'Physical room not found.'; end if;
  if v_room.room_code is distinct from p_expected_code then raise exception 'The room name has changed. Refresh and try again.'; end if;
  if v_room.room_code is distinct from p_code then
    if exists (select 1 from public.room_reservations where property_room_id=p_room_id) then
      raise exception 'A room with booking history cannot be renamed.';
    end if;
    if exists (select 1 from public.property_rooms where property_id=v_room.property_id and id<>p_room_id and lower(room_code)=lower(p_code)) then
      raise exception 'That room name is already in use.';
    end if;
    update public.property_rooms set room_code=p_code where id=p_room_id;
    perform private.write_property_room_inventory_event(p_room_id,'room_updated',jsonb_build_object('room_code',v_room.room_code),jsonb_build_object('room_code',p_code),'Agency renamed a physical room.');
  end if;
  return p_room_id;
end;
$function$;
revoke all on function public.rename_property_room(uuid,text,text) from public, anon, authenticated;
grant execute on function public.rename_property_room(uuid,text,text) to service_role;

create or replace function public.publish_property_with_rooms(p_submission_id uuid, p_notes text, p_capacity integer)
returns uuid language plpgsql security definer set search_path = '' as $function$
declare v_property_id uuid; v_submission public.property_detail_submissions%rowtype; v_room_type_id uuid;
  v_room_type_count integer; v_range jsonb; v_number integer; v_code text; v_codes text[] := array[]::text[];
  v_existing public.property_rooms%rowtype; v_arrangement text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  select * into v_submission from public.property_detail_submissions where id=p_submission_id and status='approved' for update;
  if not found then raise exception 'Approved property details were not found.'; end if;
  if v_submission.admin_room_codes is not null then
    select coalesce(array_agg(value order by ordinality), array[]::text[]) into v_codes
    from jsonb_array_elements_text(v_submission.admin_room_codes) with ordinality;
  else
    for v_range in select value from jsonb_array_elements(v_submission.proposed_room_ranges) loop
      for v_number in (v_range->>'start')::integer..(v_range->>'end')::integer loop
        v_codes := array_append(v_codes, (v_range->>'prefix') || lpad(v_number::text, greatest((v_range->>'width')::integer, length(v_number::text)), '0'));
      end loop;
    end loop;
  end if;
  if cardinality(v_codes)>0 and (p_capacity is null or p_capacity<1 or p_capacity>20) then raise exception 'Confirm the maximum occupants for the proposed rooms.'; end if;
  v_property_id := public.publish_approved_property_details(p_submission_id,p_notes);
  if cardinality(v_codes)=0 then return v_property_id; end if;
  select count(*), min(id::text)::uuid into v_room_type_count,v_room_type_id from public.room_types
  where property_id=v_property_id and lower(btrim(name))=lower(btrim(v_submission.proposed_room_type_name));
  if v_room_type_count<>1 then raise exception 'The approved room type could not be identified uniquely.'; end if;
  v_arrangement := case when p_capacity=1 then 'private' else 'shared' end;
  foreach v_code in array v_codes loop
    select * into v_existing from public.property_rooms where property_id=v_property_id and lower(room_code)=lower(v_code);
    if found then
      if v_existing.room_type_id<>v_room_type_id or v_existing.capacity_verified_at is null or v_existing.max_occupancy<>p_capacity or v_existing.occupancy_arrangement<>v_arrangement then
        raise exception 'An existing room conflicts with the approved room proposal.';
      end if;
    else
      perform public.register_verified_property_room(v_room_type_id,v_code,'available',v_arrangement,p_capacity,array[]::text[]);
    end if;
  end loop;
  return v_property_id;
end;
$function$;
