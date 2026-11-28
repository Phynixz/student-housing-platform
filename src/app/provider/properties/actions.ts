"use server";

import { redirect } from "next/navigation";

import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

function propertyMessage(propertyId: string, message: string) {
  return `/provider/properties/${encodeURIComponent(propertyId)}?message=${encodeURIComponent(message)}`;
}

export async function submitPropertyForReview(formData: FormData) {
  const { provider } = await requireLandlord();
  const propertyId = String(formData.get("propertyId") ?? "").trim();

  if (!propertyId) {
    redirect("/provider/properties?error=Property+could+not+be+submitted.");
  }

  const submissionFilter =
    `id=eq.${encodeURIComponent(propertyId)}` +
    `&provider_id=eq.${encodeURIComponent(provider.id)}` +
    "&publication_status=in.(draft,rejected)";

  let draft: Array<{ id: string; description: string }> = [];

  try {
    draft = await supabaseAuthenticatedRest<
      Array<{ id: string; description: string }>
    >(`properties?${submissionFilter}&select=id,description&limit=1`);
  } catch {
    redirect(propertyMessage(propertyId, "The hostel could not be submitted. Please try again."));
  }

  if (!draft[0]) {
    redirect(
      propertyMessage(
        propertyId,
        "Only a draft or returned hostel you own can be submitted for agency review.",
      ),
    );
  }

  if (draft[0].description.trim().length < 20) {
    redirect(
      propertyMessage(
        propertyId,
        "Add a property description of at least 20 characters before submitting.",
      ),
    );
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
    redirect(
      propertyMessage(
        propertyId,
        "The hostel could not be submitted for review. Please try again.",
      ),
    );
  }

  if (updated.length === 0) {
    redirect(
      propertyMessage(
        propertyId,
        "The hostel is no longer available for submission.",
      ),
    );
  }

  redirect(
    propertyMessage(
      propertyId,
      "Hostel submitted to De Crown Agency for review.",
    ),
  );
}
