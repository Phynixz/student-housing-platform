import "server-only";

import { supabasePublicRest } from "@/lib/supabase/public-rest";
import { getApprovedPropertyDetails } from "@/lib/data/public-property-details";
import { propertyImagePublicUrl } from "@/lib/property-images";
import type {
  PropertyAvailability,
  StudentProperty,
  StudentPropertyRoomType,
} from "@/types/property";

interface PublicPropertyRow {
  id: string;
  slug: string;
  name: string;
  area: string;
  description: string;
  distance_label: string | null;
  verification_status: "verified";
  universities: {
    id: string;
    name: string;
  } | null;
  room_types: Array<{
    id: string;
    name: string;
    annual_rent: number;
    capacity: number;
    total_count: number;
    available_count: number;
    availability_updated_at: string;
    property_fees: Array<{
      label: string;
      amount: number;
      required: boolean;
    }>;
  }>;
  property_images: Array<{
    id: string;
    storage_path: string;
    alt_text: string;
    sort_order: number;
  }>;
  property_amenities: Array<{
    amenities: {
      name: string;
    } | null;
  }>;
}

function availabilityFor(availableRooms: number): PropertyAvailability {
  if (availableRooms <= 0) {
    return "occupied";
  }

  return availableRooms <= 3 ? "limited" : "available";
}

function mapRoomType(
  room: PublicPropertyRow["room_types"][number],
): StudentPropertyRoomType {
  const occupiedRooms = Math.max(0, room.total_count - room.available_count);

  return {
    id: room.id,
    name: room.name,
    annualRent: Number(room.annual_rent),
    totalRooms: room.total_count,
    availableRooms: room.available_count,
    occupiedRooms,
    capacity: room.capacity,
    availability: availabilityFor(room.available_count),
    fees: [
      {
        label: "Annual rent",
        amount: Number(room.annual_rent),
        required: true,
      },
      ...room.property_fees.map((fee) => ({
        label: fee.label,
        amount: Number(fee.amount),
        required: fee.required,
      })),
    ],
    availabilityUpdatedAt: room.availability_updated_at,
  };
}

function mapProperty(row: PublicPropertyRow): StudentProperty | null {
  if (row.room_types.length === 0) {
    return null;
  }

  const roomTypes = [...row.room_types]
    .map(mapRoomType)
    .sort(
      (a, b) => a.annualRent - b.annualRent || a.name.localeCompare(b.name),
    );

  const primaryRoom = roomTypes[0];
  const totalRooms = roomTypes.reduce(
    (total, room) => total + room.totalRooms,
    0,
  );
  const availableRooms = roomTypes.reduce(
    (total, room) => total + room.availableRooms,
    0,
  );
  const occupiedRooms = Math.max(0, totalRooms - availableRooms);
  const latestAvailabilityUpdate = roomTypes
    .map((room) => room.availabilityUpdatedAt)
    .sort()
    .at(-1) ?? primaryRoom.availabilityUpdatedAt;

  const facilities = row.property_amenities
    .map((item) => item.amenities?.name)
    .filter((name): name is string => Boolean(name));

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    universityId: row.universities?.id ?? null,
    university: row.universities?.name ?? "University not specified",
    area: row.area,
    roomType:
      roomTypes.length > 1 ? `${roomTypes.length} room types` : primaryRoom.name,
    annualRent: primaryRoom.annualRent,
    totalRooms,
    availableRooms,
    occupiedRooms,
    availability: availabilityFor(availableRooms),
    roomTypes,
    images: [...row.property_images]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((image) => ({
        id: image.id,
        url: propertyImagePublicUrl(image.storage_path),
        altText: image.alt_text,
        sortOrder: image.sort_order,
      })),
    facilities,
    description: row.description,
    distanceFromCampus: row.distance_label ?? "Distance not provided",
    utilities: [],
    fees: primaryRoom.fees,
    availabilityUpdatedAt: latestAvailabilityUpdate,
    verified: row.verification_status === "verified",
  };
}

const PUBLIC_PROPERTY_SELECT =
  "id,slug,name,area,description,distance_label,verification_status,universities(id,name),room_types(id,name,annual_rent,capacity,total_count,available_count,availability_updated_at,property_fees(label,amount,required)),property_images(id,storage_path,alt_text,sort_order),property_amenities(amenities(name))";

export async function getPublishedProperties() {
  const rows = await supabasePublicRest<PublicPropertyRow[]>(
    `properties?publication_status=eq.published&verification_status=eq.verified&select=${PUBLIC_PROPERTY_SELECT}&order=published_at.desc`,
    { cache: "no-store" },
  );

  return rows.map(mapProperty).filter((property): property is StudentProperty => Boolean(property));
}

export async function getPublishedPropertyBySlug(slug: string) {
  const rows = await supabasePublicRest<PublicPropertyRow[]>(
    `properties?slug=eq.${encodeURIComponent(slug)}&publication_status=eq.published&verification_status=eq.verified&select=${PUBLIC_PROPERTY_SELECT}&limit=1`,
    { cache: "no-store" },
  );

  if (!rows[0]) {
    return null;
  }

  const property = mapProperty(rows[0]);
  if (!property) {
    return null;
  }

  const details = await getApprovedPropertyDetails(property.id);
  if (!details) {
    return property;
  }

  return {
    ...property,
    description: details.description || property.description,
    facilities: [
      ...new Set([
        ...property.facilities,
        ...details.facility_notes.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      ]),
    ],
    utilities: [
      ...new Set([
        ...details.utility_details.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      ]),
    ],
    securityDetails: details.security_details,
    connectivityDetails: details.connectivity_details,
  };
}
