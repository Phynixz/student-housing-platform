"use server";

import { redirect } from "next/navigation";

import type { FormActionState } from "@/components/provider/ActionStateForm";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export async function submitPropertyForReview(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { provider } = await requireLandlord();
  const propertyId = String(formData.get("propertyId") ?? "").trim();

  if (!propertyId) {
    return { error: "Property could not be submitted. Refresh and try again." };
  }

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

  if (draft[0].description.trim().length < 20) {
    return {
      error:
        "Add a property description of at least 20 characters before submitting.",
    };
  }

  if (draft[0].property_images.length === 0) {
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
  } catch {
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
