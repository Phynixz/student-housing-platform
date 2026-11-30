import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export interface AdminInventoryData {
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
  rooms: Array<{
    id: string;
    property_id: string;
    room_type_id: string;
    room_code: string;
    operational_status: "available" | "maintenance" | "inactive";
    created_at: string;
  }>;
}

export async function getAdminInventory(): Promise<AdminInventoryData> {
  await requireAdmin("/admin/inventory");

  const [universities, sessions, properties, roomTypes, rooms] =
    await Promise.all([
      supabaseSecretRest<AdminInventoryData["universities"]>(
        "universities?select=id,name,city,state&order=name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["sessions"]>(
        "academic_sessions?select=id,university_id,name,starts_on,ends_on,status,created_at&order=starts_on.desc,name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["properties"]>(
        "properties?select=id,name,university_id,publication_status,verification_status&order=name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["roomTypes"]>(
        "room_types?select=id,property_id,name&order=name.asc",
      ),
      supabaseSecretRest<AdminInventoryData["rooms"]>(
        "property_rooms?select=id,property_id,room_type_id,room_code,operational_status,created_at&order=property_id.asc,room_code.asc",
      ),
    ]);

  return { universities, sessions, properties, roomTypes, rooms };
}
