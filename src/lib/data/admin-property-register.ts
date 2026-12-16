import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import type { Database } from "@/types/database";

type PublicationStatus = Database["public"]["Enums"]["publication_status"];

export const propertyStateLabels: Record<PublicationStatus, string> = {
  draft: "Draft",
  pending_review: "In review",
  published: "Published",
  rejected: "Rejected",
  archived: "Archived",
};

interface AdminRegisterProperty {
  id: string;
  name: string;
  area: string;
  publication_status: PublicationStatus;
  verification_status: string;
  universities: { name: string } | null;
  providers: { display_name: string | null; provider_type: string; verification_status: string } | null;
}

export async function getAdminPropertyRegister() {
  await requireAdmin("/admin/properties");

  // A full response may be at PostgREST's row limit. Probe the next offset
  // so the UI can distinguish an incomplete register from an exact fit.
  const properties = await supabaseSecretRest<AdminRegisterProperty[]>(
    "properties?select=id,name,area,publication_status,verification_status,universities(name),providers(display_name,provider_type,verification_status)&order=name.asc,id.asc&limit=1000",
  );
  const next = properties.length === 1000
    ? await supabaseSecretRest<{ id: string }[]>("properties?select=id&order=name.asc,id.asc&offset=1000&limit=1")
    : [];

  return { properties, hasMore: next.length > 0 };
}
