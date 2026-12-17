alter table public.property_detail_submissions
  add column proposed_room_ranges jsonb not null default '[]'::jsonb
  check (jsonb_typeof(proposed_room_ranges) = 'array');

create function public.save_property_details_with_room_ranges(
  p_property_id uuid,
  p_submission_id uuid,
  p_description text,
  p_facility_notes text,
  p_security_details text,
  p_utility_details text,
  p_connectivity_details text,
  p_amenity_ids uuid[],
  p_photo_paths text[],
  p_room_type_name text,
  p_annual_rent numeric,
  p_required_fees jsonb,
  p_reported_physical_room_count integer,
  p_room_ranges jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_submission_id uuid;
  v_range jsonb;
  v_prefix text;
  v_start integer;
  v_end integer;
  v_width integer;
  v_code text;
  v_codes text[] := array[]::text[];
  v_number integer;
begin
  if jsonb_typeof(p_room_ranges) is distinct from 'array'
     or jsonb_array_length(p_room_ranges) > 20 then
    raise exception 'Provide no more than 20 room ranges.';
  end if;

  for v_range in select value from jsonb_array_elements(p_room_ranges) loop
    if jsonb_typeof(v_range) is distinct from 'object'
       or jsonb_typeof(v_range->'prefix') is distinct from 'string'
       or jsonb_typeof(v_range->'start') is distinct from 'number'
       or jsonb_typeof(v_range->'end') is distinct from 'number'
       or jsonb_typeof(v_range->'width') is distinct from 'number'
       or (v_range->>'start') !~ '^[0-9]{1,6}$'
       or (v_range->>'end') !~ '^[0-9]{1,6}$'
       or (v_range->>'width') !~ '^[1-6]$' then
      raise exception 'A proposed room range is invalid.';
    end if;
    v_prefix := v_range->>'prefix';
    v_start := (v_range->>'start')::integer;
    v_end := (v_range->>'end')::integer;
    v_width := (v_range->>'width')::integer;
    if v_prefix <> btrim(v_prefix) or length(v_prefix) > 70
       or v_start < 1 or v_end < v_start or v_end - v_start >= 500 then
      raise exception 'A proposed room range is invalid.';
    end if;
    for v_number in v_start..v_end loop
      v_code := lower(v_prefix || lpad(v_number::text, greatest(v_width, length(v_number::text)), '0'));
      if v_code = any(v_codes) then
        raise exception 'Proposed room ranges must not overlap.';
      end if;
      v_codes := array_append(v_codes, v_code);
      if cardinality(v_codes) > 500 or cardinality(v_codes) > p_reported_physical_room_count then
        raise exception 'The proposed room ranges exceed the reported room count or limit.';
      end if;
    end loop;
  end loop;

  v_submission_id := public.save_property_details_draft_with_proposal(
    p_property_id, p_submission_id, p_description, p_facility_notes,
    p_security_details, p_utility_details, p_connectivity_details,
    p_amenity_ids, p_photo_paths, p_room_type_name, p_annual_rent,
    p_required_fees, p_reported_physical_room_count
  );
  update public.property_detail_submissions
  set proposed_room_ranges = p_room_ranges
  where id = v_submission_id and provider_id = (select private.current_provider_id())
    and status in ('draft', 'changes_requested');
  if not found then
    raise exception 'The property details draft is no longer editable.';
  end if;
  return v_submission_id;
end;
$function$;

revoke all on function public.save_property_details_with_room_ranges(
  uuid, uuid, text, text, text, text, text, uuid[], text[], text, numeric, jsonb, integer, jsonb
) from public, anon, service_role;
grant execute on function public.save_property_details_with_room_ranges(
  uuid, uuid, text, text, text, text, text, uuid[], text[], text, numeric, jsonb, integer, jsonb
) to authenticated;

create function public.register_proposed_room_range(
  p_submission_id uuid,
  p_range_index integer,
  p_room_type_id uuid,
  p_occupancy_arrangement text,
  p_max_occupancy integer,
  p_feature_keys text[] default array[]::text[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_submission public.property_detail_submissions%rowtype;
  v_range jsonb;
  v_number integer;
  v_start integer;
  v_end integer;
  v_width integer;
  v_code text;
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Trusted agency server access is required.';
  end if;
  if p_range_index is null or p_range_index < 0
     or p_max_occupancy is null or p_max_occupancy > 20 then
    raise exception 'Choose a valid proposed range and verified capacity.';
  end if;
  select * into v_submission
  from public.property_detail_submissions
  where id = p_submission_id and status = 'approved'
  for update;
  if not found or p_range_index >= jsonb_array_length(v_submission.proposed_room_ranges)
     or not exists (
       select 1 from public.room_types
       where id = p_room_type_id and property_id = v_submission.property_id
     ) or exists (
       select 1 from public.property_detail_submissions newer
       where newer.property_id = v_submission.property_id and newer.status = 'approved'
         and (newer.updated_at, newer.id) > (v_submission.updated_at, v_submission.id)
     ) then
    raise exception 'The approved room proposal is unavailable or has been superseded.';
  end if;
  if v_submission.reported_physical_room_count is null or (
    select coalesce(sum((item->>'end')::integer - (item->>'start')::integer + 1), 0)
    from jsonb_array_elements(v_submission.proposed_room_ranges) item
  ) > least(v_submission.reported_physical_room_count, 500) then
    raise exception 'The proposed room ranges exceed the reported room count or limit.';
  end if;
  perform 1 from public.properties where id = v_submission.property_id for update;
  if not found then
    raise exception 'The property is no longer available.';
  end if;
  v_range := v_submission.proposed_room_ranges->p_range_index;
  v_start := (v_range->>'start')::integer;
  v_end := (v_range->>'end')::integer;
  v_width := (v_range->>'width')::integer;
  for v_number in v_start..v_end loop
    v_code := (v_range->>'prefix') || lpad(v_number::text, greatest(v_width, length(v_number::text)), '0');
    if exists (
      select 1 from public.property_rooms
      where property_id = v_submission.property_id and lower(room_code) = lower(v_code)
    ) then
      raise exception 'A room identifier in this range is already registered.';
    end if;
    perform public.register_verified_property_room(
      p_room_type_id, v_code, 'available', p_occupancy_arrangement,
      p_max_occupancy, p_feature_keys
    );
  end loop;
  return v_end - v_start + 1;
end;
$function$;

revoke all on function public.register_proposed_room_range(uuid, integer, uuid, text, integer, text[])
from public, anon, authenticated;
grant execute on function public.register_proposed_room_range(uuid, integer, uuid, text, integer, text[])
to service_role;
