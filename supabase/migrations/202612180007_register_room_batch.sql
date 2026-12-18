-- Register a confirmed list as one transaction. A conflict rolls back the
-- whole batch; existing rooms and their bookings are never changed.
create function public.register_verified_room_batch(
  p_room_type_id uuid, p_room_codes text[], p_operational_status text,
  p_occupancy_arrangement text, p_max_occupancy integer, p_feature_keys text[]
) returns integer
language plpgsql security definer set search_path = '' as $function$
declare v_property_id uuid; v_code text; v_seen text[] := array[]::text[];
begin
  if coalesce((select auth.role()), '') <> 'service_role' then raise exception 'Trusted agency server access is required.'; end if;
  if p_room_type_id is null or p_room_codes is null or cardinality(p_room_codes) not between 1 and 500
     or p_max_occupancy is null or p_max_occupancy > 20 then raise exception 'Provide a valid room list and capacity.'; end if;
  foreach v_code in array p_room_codes loop
    if v_code is null or v_code <> btrim(v_code) or length(v_code) not between 1 and 80 or lower(v_code)=any(v_seen) then
      raise exception 'Room names must be unique and between 1 and 80 characters.';
    end if;
    v_seen := array_append(v_seen, lower(v_code));
  end loop;
  select t.property_id into v_property_id from public.room_types t
  join public.properties p on p.id=t.property_id
  where t.id=p_room_type_id and p.publication_status='published' and p.verification_status='verified'
  for update of p;
  if not found then raise exception 'Rooms can only be registered for an approved property and existing room type.'; end if;
  if exists (select 1 from public.property_rooms r where r.property_id=v_property_id and lower(r.room_code)=any(v_seen)) then
    raise exception 'A room name is already registered for this property.';
  end if;
  foreach v_code in array p_room_codes loop
    perform public.register_verified_property_room(p_room_type_id,v_code,p_operational_status,p_occupancy_arrangement,p_max_occupancy,p_feature_keys);
  end loop;
  return cardinality(p_room_codes);
end;
$function$;
revoke all on function public.register_verified_room_batch(uuid,text[],text,text,integer,text[]) from public, anon, authenticated;
grant execute on function public.register_verified_room_batch(uuid,text[],text,text,integer,text[]) to service_role;
