import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { getApprovedRoomRanges } from "@/lib/data/proposed-room-ranges";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export interface AdminInventoryData {
  roomProposals: Awaited<ReturnType<typeof getApprovedRoomRanges>>;
  universities: Array<{
    id: string;
    name: string;
    city: string;
    state: string;
  }>;
  sessions: Array<{
    id: string;
    university_id: string;
    name: string;
    starts_on: string;
    ends_on: string;
    status: "draft" | "open" | "closed" | "archived";
    automatic?: boolean;
    created_at: string;
  }>;
  properties: Array<{
    id: string;
    name: string;
    university_id: string;
    publication_status:
      | "draft"
      | "pending_review"
      | "published"
      | "rejected"
      | "archived";
    verification_status: "unverified" | "pending" | "verified" | "rejected";
  }>;
  roomTypes: Array<{
    id: string;
    property_id: string;
    name: string;
  }>;
  features: Array<{
    feature_key: string;
    display_name: string;
  }>;
  rooms: Array<{
    id: string;
    property_id: string;
    room_type_id: string;
    room_code: string;
    operational_status: "available" | "maintenance" | "inactive";
    occupancy_arrangement: "private" | "shared" | null;
    max_occupancy: number | null;
    capacity_verified_at: string | null;
    feature_keys: string[];
    created_at: string;
  }>;
}

export async function getAdminInventory(): Promise<AdminInventoryData> {
  await requireAdmin("/admin/inventory");

  const [universities, sessions, properties, roomTypes, features, rooms, roomFeatures, roomProposals] =
    await Promise.all([
      supabaseSecretRest<AdminInventoryData["universities"]>(
        "universities?select=id,name,city,state&order=name.asc",
      ),
      getSessionsWithOptionalAutomation(),
      supabaseSecretRest<AdminInventoryData["properties"]>(
        "properties?select=id,name,university_id,publication_status,verification_status&order=name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["roomTypes"]>(
        "room_types?select=id,property_id,name&order=name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["features"]>(
        "room_features?select=feature_key,display_name&order=display_name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["rooms"]>(
        "property_rooms?select=id,property_id,room_type_id,room_code,operational_status,occupancy_arrangement,max_occupancy,capacity_verified_at,created_at&order=property_id.asc,room_code.asc",
      ),
      supabaseSecretRest<Array<{ property_room_id: string; feature_key: string }>>(
        "property_room_features?select=property_room_id,feature_key",
      ),
      getApprovedRoomRanges(),
    ]);

  const featureKeysByRoom = new Map<string, string[]>();
  for (const feature of roomFeatures) {
    const keys = featureKeysByRoom.get(feature.property_room_id) ?? [];
    keys.push(feature.feature_key);
    featureKeysByRoom.set(feature.property_room_id, keys);
  }

  return {
    roomProposals,
    universities,
    sessions,
    properties,
    roomTypes,
    features,
    rooms: rooms.map((room) => ({
      ...room,
      feature_keys: featureKeysByRoom.get(room.id) ?? [],
    })),
  };
}

async function getSessionsWithOptionalAutomation() {
  const fields = "id,university_id,name,starts_on,ends_on,status,created_at";
  try {
    return await supabaseSecretRest<AdminInventoryData["sessions"]>(`academic_sessions?select=${fields},automatic&order=starts_on.desc,name.asc`);
  } catch (error) {
    if (!(error instanceof Error) || !/"code"\s*:\s*"42703"/.test(error.message) || !error.message.includes("automatic")) throw error;
    return supabaseSecretRest<AdminInventoryData["sessions"]>(`academic_sessions?select=${fields}&order=starts_on.desc,name.asc`);
  }
}
