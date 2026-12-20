import "server-only";

import { directory, type DirectoryQuery } from "./admin-directory";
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

export function getAdminPropertyRegister(params: DirectoryQuery) {
  return directory<AdminRegisterProperty>(
    "properties",
    params,
    "id,name,area,publication_status,verification_status,universities(name),providers(display_name,provider_type,verification_status)",
  );
}
