import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export type PropertyDetailsStatus =
  | "draft"
  | "pending_review"
  | "changes_requested"
  | "approved"
  | "rejected";

export interface PropertyDetailSubmission {
  id: string;
  property_id: string;
  provider_id: string;
  description: string;
  facility_notes: string;
  security_details: string;
  utility_details: string;
  connectivity_details: string;
  amenity_ids: string[];
  photo_paths: string[];
  status: PropertyDetailsStatus;
  feedback: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  photos_published_at: string | null;
  updated_at: string;
  properties?: {
    id: string;
    name: string;
    slug: string;
    area: string;
    providers: {
      display_name: string | null;
      verification_status: string;
    } | null;
  } | null;
}

export type PropertyDetailsSubmissionsResult =
  | { status: "available"; submissions: PropertyDetailSubmission[] }
  | { status: "unavailable" };

export async function getPropertyDetailsSubmissions(
  propertyId: string,
  providerId: string,
): Promise<PropertyDetailsSubmissionsResult> {
  try {
    const submissions = await supabaseAuthenticatedRest<
      PropertyDetailSubmission[]
    >(
      `property_detail_submissions?property_id=eq.${encodeURIComponent(
        propertyId,
      )}&provider_id=eq.${encodeURIComponent(
        providerId,
      )}&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at&order=updated_at.desc&limit=20`,
    );

    return { status: "available", submissions };
  } catch (error) {
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST205"/.test(error.message)
    ) {
      return { status: "unavailable" };
    }

    throw error;
  }
}

export async function getEditablePropertyDetailSubmission(
  propertyId: string,
  providerId: string,
  submissionId: string,
) {
  const rows = await supabaseAuthenticatedRest<PropertyDetailSubmission[]>(
    `property_detail_submissions?id=eq.${encodeURIComponent(
      submissionId,
    )}&property_id=eq.${encodeURIComponent(
      propertyId,
    )}&provider_id=eq.${encodeURIComponent(
      providerId,
    )}&status=in.(draft,changes_requested)&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at&limit=1`,
  );

  return rows[0] ?? null;
}

export async function getPendingPropertyDetailSubmissions() {
  await requireAdmin();

  try {
    const submissions = await supabaseSecretRest<PropertyDetailSubmission[]>(
      "property_detail_submissions?or=(status.eq.pending_review,and(status.eq.approved,photos_published_at.is.null))&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at,properties(id,name,slug,area,providers(display_name,verification_status))&order=submitted_at.asc",
    );

    return { status: "available" as const, submissions };
  } catch (error) {
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST205"/.test(error.message)
    ) {
      return { status: "unavailable" as const };
    }

    throw error;
  }
}
