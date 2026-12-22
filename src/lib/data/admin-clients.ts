import "server-only";

import { directory, type DirectoryQuery } from "@/lib/data/admin-directory";

export interface AdminClient {
  id: string;
  display_name: string | null;
  provider_type: string;
  profile_id: string;
  verification_status: string;
  created_at: string;
  profiles: { full_name: string | null; phone: string | null } | null;
  properties: Array<{
    id: string;
    name: string;
    area: string;
    publication_status: string;
    verification_status: string;
  }>;
}

export function getAdminClients(params: DirectoryQuery = {}) {
  return directory<AdminClient>(
    "clients",
    params,
    "id,profile_id,display_name,provider_type,verification_status,created_at,profiles(full_name,phone),properties(id,name,area,publication_status,verification_status)",
  );
}
