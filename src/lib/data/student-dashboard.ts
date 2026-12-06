import "server-only";

import { getRoomInventorySummary } from "@/lib/data/public-properties";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface SavedHomeSummary {
  property_id: string;
  created_at: string;
  properties: {
    name: string;
    slug: string;
    area: string;
    verification_status: "verified" | "pending" | "unverified" | "rejected";
    universities: {
      name: string;
    } | null;
    room_types: Array<{
      id: string;
      name: string;
      annual_rent: number;
      total_rooms: number;
      available_rooms: number;
    }>;
    property_images: Array<{
      storage_path: string;
      alt_text: string;
      sort_order: number;
    }>;
  } | null;
}

export interface InspectionSummary {
  id: string;
  preferred_date: string;
  occupant_group_size: "1" | "2" | "3" | "4+";
  status: "requested" | "confirmed" | "completed" | "cancelled" | "declined";
  room_type_id: string | null;
  room_types: {
    name: string;
  } | null;
  properties: {
    name: string;
    slug: string;
  } | null;
}

export async function getStudentDashboardData() {
  const [savedHomes, inspections] = await Promise.all([
    supabaseAuthenticatedRest<SavedHomeSummary[]>(
      "saved_properties?select=property_id,created_at,properties(name,slug,area,verification_status,universities(name),room_types(id,name,annual_rent),property_images(storage_path,alt_text,sort_order))&order=created_at.desc",
    ),
    supabaseAuthenticatedRest<InspectionSummary[]>(
      "inspection_requests?select=id,preferred_date,occupant_group_size,status,room_type_id,room_types(name),properties(name,slug)&order=created_at.desc",
    ),
  ]);

  const inventory = await getRoomInventorySummary(
    savedHomes.map((item) => item.property_id),
  );
  const inventoryByRoomType = new Map(
    inventory.map((item) => [item.room_type_id, item]),
  );

  return {
    savedHomes: savedHomes.map((item) => ({
      ...item,
      properties: item.properties
        ? {
            ...item.properties,
            room_types: item.properties.room_types.map((room) => {
              const summary = inventoryByRoomType.get(room.id);
              return {
                ...room,
                total_rooms: summary?.total_rooms ?? 0,
                available_rooms: summary?.available_rooms ?? 0,
              };
            }),
          }
        : null,
    })),
    inspections,
  };
}
