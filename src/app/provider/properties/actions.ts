"use server";

import { redirect } from "next/navigation";

import type { FormActionState } from "@/components/provider/ActionStateForm";
import { landlordPhone, submissionContactMessage } from "@/lib/provider/contact";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getLatestPropertyDetailsStatuses } from "@/lib/data/property-details";
import {
  listingReviewBlocker,
  listingSubmissionBlocker,
} from "@/lib/provider/listing-progress";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export async function submitPropertyForReview(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { provider, profile } = await requireLandlord();
  const propertyId = String(formData.get("propertyId") ?? "").trim();

  if (!propertyId) {
    return { error: "Property could not be submitted. Refresh and try again." };
  }

  if (!landlordPhone(profile?.phone)) return { error: submissionContactMessage };

  const submissionFilter =
    `id=eq.${encodeURIComponent(propertyId)}` +
    `&provider_id=eq.${encodeURIComponent(provider.id)}` +
    "&publication_status=in.(draft,rejected)";

  let draft: Array<{
    id: string;
    description: string;
    property_images: Array<{ id: string }>;
  }> = [];

  try {
    draft = await supabaseAuthenticatedRest<
      Array<{
        id: string;
        description: string;
        property_images: Array<{ id: string }>;
      }>
    >(`properties?${submissionFilter}&select=id,description,property_images(id)&limit=1`);
  } catch {
    return { error: "The hostel could not be submitted. Please try again." };
  }

  if (!draft[0]) {
    return {
      error:
        "Only a draft or returned hostel you own can be submitted for agency review.",
    };
  }

  let detailsResult: Awaited<ReturnType<typeof getLatestPropertyDetailsStatuses>>;
  try {
    detailsResult = await getLatestPropertyDetailsStatuses(
      [propertyId],
      provider.id,
    );
  } catch {
    return {
      error: "Property details review status could not be checked. Please try again.",
    };
  }

  const latestDetails =
    detailsResult.status === "available"
      ? detailsResult.submissions[0] ?? null
      : null;
  const detailsBlocker = listingSubmissionBlocker({
    detailsAvailable: detailsResult.status === "available",
    detailStatus:
      detailsResult.status === "available"
        ? latestDetails?.status ?? null
        : undefined,
    photoPublicationPending: Boolean(
      latestDetails?.status === "approved" &&
        latestDetails.photo_paths.length > 0 &&
        !latestDetails.photos_published_at,
    ),
  });
  if (detailsBlocker) {
    return { error: detailsBlocker };
  }

  const blocker = listingReviewBlocker(draft[0].description, draft[0].property_images.length);
  if (blocker === "photos") {
    return {
      error:
        "Add at least one property photograph before submitting this listing for agency review.",
    };
  }

  let updated: Array<{ id: string }> = [];

  try {
    updated = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      `properties?${submissionFilter}&select=id`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          publication_status: "pending_review",
          verification_status: "pending",
        }),
      },
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("valid landlord phone")) return { error: submissionContactMessage };
    return {
      error: "The hostel could not be submitted for review. Please try again.",
    };
  }

  if (updated.length === 0) {
    return { error: "The hostel is no longer available for submission." };
  }

  redirect(
    `/provider/properties/${encodeURIComponent(propertyId)}?message=${encodeURIComponent("Hostel submitted to De Crown Agency for review.")}`,
  );
}
