import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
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

interface RoomInventorySummaryRow {
  room_type_id: string;
  total_rooms: number;
  available_rooms: number;
  verified_capacity: number | null;
  availability_updated_at: string;
}

export class RoomInventoryUnavailableError extends Error {
  constructor() {
    super("The physical-room inventory function is unavailable.");
    this.name = "RoomInventoryUnavailableError";
  }
}

export interface AvailablePhysicalRoom {
  property_id: string;
  room_id: string;
  room_type_id: string;
  room_code: string;
  occupancy_arrangement: "private" | "shared";
  max_occupancy: number;
  available_units: number;
  feature_keys: string[];
}

function availabilityFor(
  availableRooms: number,
  totalRooms: number,
): PropertyAvailability {
  if (totalRooms <= 0) {
    return "unavailable";
  }

  if (availableRooms <= 0) {
    return "occupied";
  }

  return availableRooms <= 3 ? "limited" : "available";
}

async function serviceFees(rows: PublicPropertyRow[]) {
  const rooms = rows.flatMap(row => row.room_types.map(room => room.id));
  if (!rooms.length) return {};
  return supabasePublicRest<Record<string, number | null>>("rpc/public_service_fees", {
    method: "POST", body: JSON.stringify({ p_rooms: rooms }), cache: "no-store",
  }).catch((): Record<string, number | null> => {
    console.error("Service fee estimates unavailable.");
    return {};
  });
}

function mapRoomType(
  room: PublicPropertyRow["room_types"][number],
  inventory: RoomInventorySummaryRow | undefined,
  serviceFee: number | null | undefined,
): StudentPropertyRoomType {
  const totalRooms = inventory?.total_rooms ?? 0;
  const availableRooms = inventory?.available_rooms ?? 0;
  const unavailableRooms = Math.max(0, totalRooms - availableRooms);

  return {
    id: room.id,
    name: room.name,
    annualRent: Number(room.annual_rent),
    feeUnavailable: serviceFee == null,
    totalRooms,
    availableRooms,
    unavailableRooms,
    capacity: inventory?.verified_capacity ?? null,
    availability: availabilityFor(availableRooms, totalRooms),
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
      ...(serviceFee == null ? [] : [{ label: "De Crown Service Fee", amount: serviceFee / 100, required: true }]),
    ],
    availabilityUpdatedAt: inventory?.availability_updated_at ?? "",
  };
}

function mapProperty(
  row: PublicPropertyRow,
  inventoryByRoomType: Map<string, RoomInventorySummaryRow>,
  fees: Record<string, number | null>,
): StudentProperty | null {
  if (row.room_types.length === 0) {
    return null;
  }

  const roomTypes = [...row.room_types]
    .map((room) => mapRoomType(room, inventoryByRoomType.get(room.id), fees[room.id]))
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
  const unavailableRooms = Math.max(0, totalRooms - availableRooms);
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
    unavailableRooms,
    availability: availabilityFor(availableRooms, totalRooms),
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
  "id,slug,name,area,description,distance_label,verification_status,universities(id,name),room_types(id,name,annual_rent,property_fees(label,amount,required)),property_images(id,storage_path,alt_text,sort_order),property_amenities(amenities(name))";

export async function getRoomInventorySummary(
  propertyIds: string[],
  sessionId?: string,
) {
  if (propertyIds.length === 0) {
    return [];
  }

  try {
    return await supabasePublicRest<RoomInventorySummaryRow[]>(
      "rpc/get_public_room_inventory_summary",
      {
        method: "POST",
        body: JSON.stringify({
          p_property_ids: propertyIds,
          p_academic_session_id: sessionId ?? null,
        }),
        cache: "no-store",
      },
    );
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST202"/.test(error.message)) {
      console.error("Physical-room inventory RPC is unavailable (PGRST202).");
      throw new RoomInventoryUnavailableError();
    }
    throw error;
  }
}

export async function getAvailablePhysicalRooms(
  sessionId: string,
  propertyId: string,
  authenticatedStudent: boolean,
) {
  try {
    if (authenticatedStudent) {
      return await supabaseAuthenticatedRest<AvailablePhysicalRoom[]>(
        "rpc/get_available_physical_rooms",
        {
          method: "POST",
          body: JSON.stringify({
            p_academic_session_id: sessionId,
            p_property_ids: [propertyId],
          }),
          cache: "no-store",
        },
      );
    }
    return await supabasePublicRest<AvailablePhysicalRoom[]>(
      "rpc/get_public_available_physical_rooms",
      {
        method: "POST",
        body: JSON.stringify({
          p_academic_session_id: sessionId,
          p_property_id: propertyId,
        }),
        cache: "no-store",
      },
    );
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST202"/.test(error.message)) {
      console.error("Physical-room discovery RPC is unavailable (PGRST202).");
      throw new RoomInventoryUnavailableError();
    }
    throw error;
  }
}

function inventoryByRoomType(rows: RoomInventorySummaryRow[]) {
  return new Map(rows.map((row) => [row.room_type_id, row]));
}

interface PublicListingOptions {
  allowMissingInventory?: boolean;
}

export async function getPublishedProperties(
  sessionId?: string,
  options: PublicListingOptions = {},
) {
  const rows = await supabasePublicRest<PublicPropertyRow[]>(
    `properties?publication_status=eq.published&verification_status=eq.verified&select=${PUBLIC_PROPERTY_SELECT}&order=published_at.desc`,
    { cache: "no-store" },
  );

  let inventory: RoomInventorySummaryRow[] | null;
  try {
    inventory = await getRoomInventorySummary(
      rows.map((row) => row.id),
      sessionId,
    );
  } catch (error) {
    if (!(error instanceof RoomInventoryUnavailableError)) throw error;
    if (!options.allowMissingInventory) return { status: "inventory_unavailable" as const };
    inventory = null;
  }
  const fees = await serviceFees(rows);
  const summariesByRoomType = inventoryByRoomType(inventory ?? []);

  return {
    status: "available" as const,
    properties: rows
      .map((row) => mapProperty(row, summariesByRoomType, fees))
      .filter((property): property is StudentProperty => Boolean(property))
      .map((property) => inventory === null ? { ...property, inventoryUnavailable: true } : property),
  };
}

export async function getPublishedPropertyBySlug(
  slug: string,
  sessionId?: string,
  options: PublicListingOptions = {},
) {
  const rows = await supabasePublicRest<PublicPropertyRow[]>(
    `properties?slug=eq.${encodeURIComponent(slug)}&publication_status=eq.published&verification_status=eq.verified&select=${PUBLIC_PROPERTY_SELECT}&limit=1`,
    { cache: "no-store" },
  );

  if (!rows[0]) {
    return null;
  }

  const inventory = await getRoomInventorySummary([rows[0].id], sessionId).catch((error: unknown) => {
    if (options.allowMissingInventory && error instanceof RoomInventoryUnavailableError) return null;
    throw error;
  });
  const property = mapProperty(rows[0], inventoryByRoomType(inventory ?? []), await serviceFees(rows));
  if (!property) {
    return null;
  }
  if (inventory === null) property.inventoryUnavailable = true;

  const details = await getApprovedPropertyDetails(property.id);
  if (!details) {
    return property;
  }

  return {
    ...property,
    description: property.description || details.description,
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
