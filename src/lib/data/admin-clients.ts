import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export interface AdminClient {
  id: string;
  display_name: string | null;
  provider_type: string;
  verification_status: string;
  created_at: string;
  profiles: { full_name: string | null; phone: string | null } | null;
  properties: Array<{ id: string; name: string; area: string; publication_status: string; verification_status: string }>;
}

export async function getAdminClients() {
  await requireAdmin("/admin/clients");
  const clients = await supabaseSecretRest<AdminClient[]>(
    "providers?select=id,display_name,provider_type,verification_status,created_at,profiles(full_name,phone),properties(id,name,area,publication_status,verification_status)&order=created_at.desc,id.desc&limit=1000",
  );
  const next = clients.length === 1000
    ? await supabaseSecretRest<{ id: string }[]>("providers?select=id&order=created_at.desc,id.desc&offset=1000&limit=1")
    : [];
  return { clients, hasMore: next.length > 0 };
}
