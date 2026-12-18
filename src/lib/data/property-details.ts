import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { fetchWithOptionalRoomCount } from "@/lib/data/property-details-schema";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export type PropertyDetailsStatus =
  | "draft"
  | "pending_review"
  | "changes_requested"
  | "approved"
  | "rejected";

export type PropertyDetailReviewDecision =
  | "approved"
  | "changes_requested"
  | "rejected";

export type PropertyDetailReviewFilter =
  | "all"
  | "pending_review"
  | PropertyDetailReviewDecision;

export interface PropertyDetailReviewEvent {
  id: string;
  submission_id: string;
  reviewer_email: string;
  decision: PropertyDetailReviewDecision;
  notes: string | null;
  created_at: string;
}

export interface LandlordPropertyDetailReviewEvent {
  id: string;
  submission_id: string;
  decision: PropertyDetailReviewDecision;
  notes: string | null;
  created_at: string;
}

export type LandlordPropertyDetailReviewHistoryResult =
  | { status: "available"; events: LandlordPropertyDetailReviewEvent[] }
  | { status: "unavailable" };

export interface PropertyDetailFeeProposal {
  label: string;
  amount: number;
  required: true;
}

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
  reported_physical_room_count?: number | null;
  proposed_room_ranges?: Array<{ prefix: string; start: number; end: number; width: number }>;
  admin_room_codes?: string[] | null;
  proposed_room_type_name: string;
  proposed_annual_rent: number | null;
  proposed_required_fees: PropertyDetailFeeProposal[];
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
    universities?: { name: string } | null;
    publication_status: string;
    verification_status: string;
    providers: {
      display_name: string | null;
      verification_status: string;
    } | null;
  } | null;
}

export type AdminPropertyDetailSubmission = PropertyDetailSubmission & {
  review_events: PropertyDetailReviewEvent[];
};

export type PropertyDetailsSubmissionsResult =
  | { status: "available"; submissions: PropertyDetailSubmission[]; roomCountAvailable: boolean }
  | { status: "unavailable" };

export interface LatestPropertyDetailsStatus {
  property_id: string;
  photo_paths: string[];
  photos_published_at: string | null;
  status: PropertyDetailsStatus;
  feedback: string | null;
  submitted_at: string | null;
  updated_at: string;
}

export type LatestPropertyDetailsStatusResult =
  | { status: "available"; submissions: LatestPropertyDetailsStatus[] }
  | { status: "unavailable" };

export type AdminPropertyDetailSubmissionsResult =
  | {
      status: "available";
      submissions: AdminPropertyDetailSubmission[];
      hasMore: boolean;
    }
  | { status: "unavailable" };

export const ADMIN_PROPERTY_DETAIL_PAGE_SIZE = 25;

export async function getPropertyDetailsSubmissions(
  propertyId: string,
  providerId: string,
): Promise<PropertyDetailsSubmissionsResult> {
  try {
    const { rows: submissions, roomCountAvailable } = await fetchWithOptionalRoomCount<PropertyDetailSubmission>(
      supabaseAuthenticatedRest,
      `property_detail_submissions?property_id=eq.${encodeURIComponent(
        propertyId,
      )}&provider_id=eq.${encodeURIComponent(
        providerId,
      )}&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,reported_physical_room_count,proposed_room_type_name,proposed_annual_rent,proposed_required_fees,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at&order=updated_at.desc,id.desc&limit=20`,
    );

    return { status: "available", submissions, roomCountAvailable };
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

export async function isReportedPhysicalRoomCountAvailable(providerId: string) {
  const result = await fetchWithOptionalRoomCount<{ id: string }>(
    supabaseAuthenticatedRest,
    `property_detail_submissions?provider_id=eq.${encodeURIComponent(providerId)}&select=id,reported_physical_room_count&limit=0`,
  );
  return result.roomCountAvailable;
}

export async function getLandlordPropertyDetailReviewHistory(
  propertyId: string,
): Promise<LandlordPropertyDetailReviewHistoryResult> {
  try {
    const events =
      await supabaseAuthenticatedRest<LandlordPropertyDetailReviewEvent[]>(
        "rpc/get_landlord_property_detail_review_history",
        {
          method: "POST",
          body: JSON.stringify({ p_property_id: propertyId }),
        },
      );

    return { status: "available", events };
  } catch (error) {
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST20[23]"/.test(error.message)
    ) {
      return { status: "unavailable" };
    }

    throw error;
  }
}

export async function getOwnedPropertyDetailSubmission(
  propertyId: string,
  providerId: string,
  submissionId: string,
) {
  const { rows } = await fetchWithOptionalRoomCount<PropertyDetailSubmission>(
    supabaseAuthenticatedRest,
    `property_detail_submissions?id=eq.${encodeURIComponent(
      submissionId,
    )}&property_id=eq.${encodeURIComponent(
      propertyId,
    )}&provider_id=eq.${encodeURIComponent(
      providerId,
    )}&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,reported_physical_room_count,proposed_room_type_name,proposed_annual_rent,proposed_required_fees,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at&limit=1`,
  );

  return rows[0] ?? null;
}

export async function getLatestPropertyDetailsStatuses(
  propertyIds: string[],
  providerId: string,
): Promise<LatestPropertyDetailsStatusResult> {
  if (propertyIds.length === 0) {
    return { status: "available", submissions: [] };
  }

  try {
    const submissions = await supabaseAuthenticatedRest<
      LatestPropertyDetailsStatus[]
    >(
      `property_detail_submissions?provider_id=eq.${encodeURIComponent(
        providerId,
      )}&property_id=in.(${propertyIds
        .map((propertyId) => encodeURIComponent(propertyId))
        .join(",")})&select=property_id,status,feedback,submitted_at,updated_at,photo_paths,photos_published_at&order=updated_at.desc,id.desc`,
    );
    const latestByProperty = new Map<string, LatestPropertyDetailsStatus>();

    for (const submission of submissions) {
      if (!latestByProperty.has(submission.property_id)) {
        latestByProperty.set(submission.property_id, submission);
      }
    }

    return { status: "available", submissions: [...latestByProperty.values()] };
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
  const { rows } = await fetchWithOptionalRoomCount<PropertyDetailSubmission>(
    supabaseAuthenticatedRest,
    `property_detail_submissions?id=eq.${encodeURIComponent(
      submissionId,
    )}&property_id=eq.${encodeURIComponent(
      propertyId,
    )}&provider_id=eq.${encodeURIComponent(
      providerId,
    )}&status=in.(draft,changes_requested)&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,reported_physical_room_count,proposed_room_type_name,proposed_annual_rent,proposed_required_fees,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at&limit=1`,
  );

  return rows[0] ?? null;
}

export async function getAdminPropertyDetailSubmissions(
  status: PropertyDetailReviewFilter,
  offset: number,
  propertyId?: string,
): Promise<AdminPropertyDetailSubmissionsResult> {
  await requireAdmin();

  try {
    const statusFilter =
      status === "all"
        ? "status=in.(pending_review,approved,changes_requested,rejected)"
        : `status=eq.${status}`;
    const { rows } = await fetchWithOptionalRoomCount<PropertyDetailSubmission>(
      supabaseSecretRest,
      `property_detail_submissions?${statusFilter}&select=id,property_id,provider_id,description,facility_notes,security_details,utility_details,connectivity_details,amenity_ids,photo_paths,reported_physical_room_count,proposed_room_ranges,admin_room_codes,proposed_room_type_name,proposed_annual_rent,proposed_required_fees,status,feedback,submitted_at,reviewed_at,photos_published_at,updated_at,properties(id,name,slug,area,publication_status,verification_status,universities(name),providers(display_name,verification_status))&order=submitted_at.desc,id.desc&limit=${ADMIN_PROPERTY_DETAIL_PAGE_SIZE + 1}&offset=${Math.max(0, Math.trunc(offset))}${propertyId ? "&property_id=eq." + encodeURIComponent(propertyId) : ""}`,
    );
    const hasMore = rows.length > ADMIN_PROPERTY_DETAIL_PAGE_SIZE;
    const submissions = rows.slice(0, ADMIN_PROPERTY_DETAIL_PAGE_SIZE);

    if (submissions.length === 0) {
      return { status: "available", submissions: [], hasMore };
    }

    const events = await supabaseSecretRest<PropertyDetailReviewEvent[]>(
      `property_detail_review_events?submission_id=in.(${submissions
        .map((submission) => submission.id)
        .join(",")})&select=id,submission_id,reviewer_email,decision,notes,created_at&order=created_at.desc`,
    );
    const eventsBySubmission = new Map<string, PropertyDetailReviewEvent[]>();

    for (const event of events) {
      const submissionEvents = eventsBySubmission.get(event.submission_id) ?? [];
      submissionEvents.push(event);
      eventsBySubmission.set(event.submission_id, submissionEvents);
    }

    return {
      status: "available",
      submissions: submissions.map((submission) => ({
        ...submission,
        review_events: eventsBySubmission.get(submission.id) ?? [],
      })),
      hasMore,
    };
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
