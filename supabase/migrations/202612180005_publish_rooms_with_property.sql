-- Publish and register the approved room identifiers together. The reviewer
-- explicitly confirms capacity; a room count alone is never used as a name.
create function public.publish_property_with_rooms(
  p_submission_id uuid, p_notes text, p_capacity integer
) returns uuid
language plpgsql security definer set search_path = '' as $function$
declare
  v_property_id uuid;
  v_submission public.property_detail_submissions%rowtype;
  v_room_type_id uuid;
  v_room_type_count integer;
  v_range jsonb;
  v_number integer;
  v_code text;
  v_existing public.property_rooms%rowtype;
  v_arrangement text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;
  select * into v_submission from public.property_detail_submissions
  where id = p_submission_id and status = 'approved' for update;
  if not found then raise exception 'Approved property details were not found.'; end if;
  if jsonb_array_length(v_submission.proposed_room_ranges) > 0
     and (p_capacity is null or p_capacity < 1 or p_capacity > 20) then
    raise exception 'Confirm the maximum occupants for the proposed rooms.';
  end if;
  v_property_id := public.publish_approved_property_details(p_submission_id, p_notes);
  if jsonb_array_length(v_submission.proposed_room_ranges) = 0 then return v_property_id; end if;
  select count(*), min(id::text)::uuid into v_room_type_count, v_room_type_id
  from public.room_types where property_id = v_property_id
    and lower(btrim(name)) = lower(btrim(v_submission.proposed_room_type_name));
  if v_room_type_count <> 1 then raise exception 'The approved room type could not be identified uniquely.'; end if;
  v_arrangement := case when p_capacity = 1 then 'private' else 'shared' end;
  for v_range in select value from jsonb_array_elements(v_submission.proposed_room_ranges) loop
    for v_number in (v_range->>'start')::integer..(v_range->>'end')::integer loop
      v_code := (v_range->>'prefix') || lpad(v_number::text, greatest((v_range->>'width')::integer, length(v_number::text)), '0');
      select * into v_existing from public.property_rooms
      where property_id = v_property_id and lower(room_code) = lower(v_code);
      if found then
        if v_existing.room_type_id <> v_room_type_id or v_existing.capacity_verified_at is null
           or v_existing.max_occupancy <> p_capacity or v_existing.occupancy_arrangement <> v_arrangement then
          raise exception 'An existing room conflicts with the approved room proposal.';
        end if;
      else
        perform public.register_verified_property_room(v_room_type_id, v_code, 'available', v_arrangement, p_capacity, array[]::text[]);
      end if;
    end loop;
  end loop;
  return v_property_id;
end;
$function$;
revoke all on function public.publish_property_with_rooms(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.publish_property_with_rooms(uuid, text, integer) to service_role;
