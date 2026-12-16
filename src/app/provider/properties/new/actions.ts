"use server";

import { randomUUID } from "node:crypto";

import { redirect } from "next/navigation";

import type { FormActionState } from "@/components/provider/ActionStateForm";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { isReportedPhysicalRoomCountAvailable } from "@/lib/data/property-details";
import { parseLandlordReportedPhysicalRoomCount } from "@/lib/provider/physical-room-count";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_REQUIRED_FEES = 20;

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function createPropertyDraft(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { provider } = await requireLandlord();
  const name = String(formData.get("name") ?? "").trim();
  const universityId = String(formData.get("universityId") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const distanceLabel = String(formData.get("distanceLabel") ?? "").trim();
  const reportedPhysicalRoomCount = parseLandlordReportedPhysicalRoomCount(
    formData.get("reportedPhysicalRoomCount"),
  );
  const roomTypeName = String(formData.get("roomTypeName") ?? "").trim();
  const annualRentText = String(formData.get("annualRent") ?? "").trim();
  const annualRent = Number(annualRentText);
  const amenityIds = formData
    .getAll("amenityIds")
    .map((value) => String(value).trim());
  const feeLabels = formData.getAll("feeLabel").map((value) => String(value).trim());
  const feeAmounts = formData.getAll("feeAmount").map((value) => String(value).trim());
  const requiredFees = feeLabels.flatMap((label, index) => {
    const amountText = feeAmounts[index] ?? "";
    if (!label && !amountText) return [];
    return [{ label, amount: Number(amountText), required: true }];
  });

  if (name.length < 3 || name.length > 120) {
    return { error: "Enter a hostel name between 3 and 120 characters." };
  }

  if (!uuidPattern.test(universityId)) {
    return { error: "Choose the university this hostel serves." };
  }

  if (area.length < 2 || area.length > 160) {
    return {
      error: "Enter an area or neighbourhood between 2 and 160 characters.",
    };
  }

  if (description.length > 4000) {
    return { error: "Keep the property description under 4,000 characters." };
  }

  if (distanceLabel.length > 160) {
    return { error: "Keep the location note under 160 characters." };
  }

  if (reportedPhysicalRoomCount === null) {
    return {
      error: "Enter a positive whole number for the total physical rooms in this property.",
    };
  }

  if (roomTypeName.length < 2 || roomTypeName.length > 120) {
    return { error: "Enter a room type name between 2 and 120 characters." };
  }

  if (!annualRentText || !Number.isFinite(annualRent) || annualRent <= 0) {
    return { error: "Enter a proposed annual rent greater than zero." };
  }

  if (
    feeLabels.length !== feeAmounts.length ||
    feeLabels.some((label, index) => {
      const amountText = feeAmounts[index]?.trim() ?? "";
      return (
        (label.length === 0) !== (amountText.length === 0) ||
        label.length > 120 ||
        (amountText.length > 0 &&
          (!Number.isFinite(Number(amountText)) || Number(amountText) < 0))
      );
    }) ||
    requiredFees.length > MAX_REQUIRED_FEES
  ) {
    return {
      error:
        "Check each required fee name and nonnegative amount. You can add up to 20 fees.",
    };
  }

  if (
    amenityIds.length > 100 ||
    amenityIds.some((id) => !uuidPattern.test(id)) ||
    new Set(amenityIds).size !== amenityIds.length
  ) {
    return { error: "Refresh the page and check the selected amenities." };
  }

  if (!(await isReportedPhysicalRoomCountAvailable(provider.id))) {
    return {
      error: "Registration is unavailable until the physical-room count database update is configured. Contact De Crown Agency.",
    };
  }

  const slug = `${slugify(name) || "hostel"}-${randomUUID().slice(0, 8)}`;
  let propertyId: string;

  try {
    propertyId = await supabaseAuthenticatedRest<string>(
      "rpc/create_property_application_draft",
      {
        method: "POST",
        body: JSON.stringify({
          p_university_id: universityId,
          p_name: name,
          p_slug: slug,
          p_description: description,
          p_area: area,
          p_distance_label: distanceLabel || null,
          p_reported_physical_room_count: reportedPhysicalRoomCount,
          p_room_type_name: roomTypeName,
          p_annual_rent: annualRent,
          p_required_fees: requiredFees,
          p_amenity_ids: amenityIds,
        }),
      },
    );
  } catch (error) {
    console.error("Property application draft could not be saved.", error);
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST202"/.test(error.message) &&
      error.message.includes("create_property_application_draft")
    ) {
      return {
        error: "Registration is unavailable until the physical-room count database update is configured. Contact De Crown Agency.",
      };
    }
    return {
      error:
        "The hostel and its review proposals could not be saved. Check the details and try again.",
    };
  }

  if (!uuidPattern.test(propertyId)) {
    return { error: "The hostel was not saved. Please try again." };
  }

  redirect(
    `/provider/properties/${propertyId}/details?message=${encodeURIComponent("Draft saved. Add photos now or return from My Properties when you are ready.")}`,
  );
}
