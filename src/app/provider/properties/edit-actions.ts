"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";

import type { FormActionState } from "@/components/provider/ActionStateForm";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function updatePropertyDraft(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { provider } = await requireLandlord();
  const propertyId = String(formData.get("propertyId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const universityId = String(formData.get("universityId") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const distanceLabel = String(formData.get("distanceLabel") ?? "").trim();

  if (!uuidPattern.test(propertyId)) {
    return { error: "This property could not be identified. Refresh and try again." };
  }
  if (name.length < 3 || name.length > 120) {
    return { error: "Enter a hostel name between 3 and 120 characters." };
  }
  if (!uuidPattern.test(universityId)) {
    return { error: "Choose the university this hostel serves." };
  }
  if (area.length < 2 || area.length > 160) {
    return { error: "Enter an area or neighbourhood between 2 and 160 characters." };
  }
  if (description.length > 4000 || distanceLabel.length > 160) {
    return { error: "Check the description and location note lengths." };
  }

  const editableFilter =
    `id=eq.${encodeURIComponent(propertyId)}` +
    `&provider_id=eq.${encodeURIComponent(provider.id)}` +
    "&publication_status=in.(draft,rejected)";

  try {
    const updated = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      `properties?${editableFilter}&select=id`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          name,
          slug: `${slugify(name) || "hostel"}-${randomUUID().slice(0, 8)}`,
          university_id: universityId,
          area,
          description,
          distance_label: distanceLabel || null,
        }),
      },
    );

    if (updated.length === 0) {
      return {
        error:
          "This property is no longer editable. Only your draft or returned submissions can be changed.",
      };
    }
  } catch {
    return {
      error:
        "Property information could not be saved. Check your entries and try again.",
    };
  }

  redirect(
    `/provider/properties/${encodeURIComponent(propertyId)}?message=${encodeURIComponent("Property information saved. Review it before resubmitting to De Crown Agency.")}`,
  );
}
