import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export type ProviderInspectionStatus =
  | "requested"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "declined";

export interface ProviderInspectionRequest {
  id: string;
  preferred_date: string;
  contact_phone: string;
  occupant_group_size: "1" | "2" | "3" | "4+";
  note: string | null;
  status: ProviderInspectionStatus;
  created_at: string;
  properties: {
    id: string;
    name: string;
    slug: string;
  } | null;
  room_types: {
    name: string;
  } | null;
}

export async function getProviderInspectionRequests() {
  return supabaseAuthenticatedRest<ProviderInspectionRequest[]>(
    "inspection_requests?select=id,preferred_date,contact_phone,occupant_group_size,note,status,created_at,properties(id,name,slug),room_types(name)&order=created_at.desc",
  );
}
