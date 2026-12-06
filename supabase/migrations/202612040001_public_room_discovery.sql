create function public.get_public_open_academic_sessions(p_university_id uuid)
returns table (
  id uuid,
  university_id uuid,
  name text,
  starts_on date,
  ends_on date
)
language sql
stable
security definer
set search_path = ''
as $function$
  select session.id, session.university_id, session.name,
    session.starts_on, session.ends_on
  from public.academic_sessions session
  where session.university_id = p_university_id
    and session.status = 'open'
    and session.ends_on > current_date
  order by session.starts_on, session.id;
$function$;

revoke all on function public.get_public_open_academic_sessions(uuid)
from public, anon, authenticated, service_role;
grant execute on function public.get_public_open_academic_sessions(uuid)
to anon, authenticated, service_role;

create function public.get_public_available_physical_rooms(
  p_academic_session_id uuid,
  p_property_id uuid
)
returns table (
  property_id uuid,
  room_id uuid,
  room_type_id uuid,
  room_code text,
  occupancy_arrangement text,
  max_occupancy integer,
  available_units integer,
  feature_keys text[]
)
language sql
stable
security definer
set search_path = ''
as $function$
  select room.property_id, room.id, room.room_type_id, room.room_code,
    room.occupancy_arrangement, room.max_occupancy,
    private.room_available_slot_count(room.id, session.id),
    coalesce(
      array_agg(feature.feature_key order by feature.feature_key)
        filter (where feature.feature_key is not null),
      array[]::text[]
    )
  from public.property_rooms room
  join public.properties property on property.id = room.property_id
  join public.academic_sessions session
    on session.id = p_academic_session_id
    and session.university_id = property.university_id
  left join public.property_room_features room_feature
    on room_feature.property_room_id = room.id
  left join public.room_features feature
    on feature.feature_key = room_feature.feature_key
  where room.property_id = p_property_id
    and room.capacity_verified_at is not null
    and room.operational_status = 'available'
    and session.status = 'open'
    and session.ends_on > current_date
    and property.publication_status = 'published'
    and property.verification_status = 'verified'
    and private.room_available_slot_count(room.id, session.id) > 0
  group by room.property_id, room.id, room.room_type_id, room.room_code,
    room.occupancy_arrangement, room.max_occupancy, session.id
  order by room.room_type_id, room.room_code;
$function$;

revoke all on function public.get_public_available_physical_rooms(uuid, uuid)
from public, anon, authenticated, service_role;
grant execute on function public.get_public_available_physical_rooms(uuid, uuid)
to anon, authenticated, service_role;
