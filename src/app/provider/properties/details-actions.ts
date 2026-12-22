"use server";

import { redirect } from "next/navigation";

import type { FormActionState } from "@/components/provider/ActionStateForm";
import { landlordPhone, submissionContactMessage } from "@/lib/provider/contact";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  getEditablePropertyDetailSubmission,
  isReportedPhysicalRoomCountAvailable,
} from "@/lib/data/property-details";
import { parseLandlordReportedPhysicalRoomCount } from "@/lib/provider/physical-room-count";
import { parseProposedRoomRanges } from "@/lib/provider/proposed-room-ranges";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_REQUIRED_FEES = 20;

function detailsUrl(propertyId: string, key: "message" | "error", text: string) {
  return `/provider/properties/${encodeURIComponent(propertyId)}/details?${key}=${encodeURIComponent(text)}`;
}

function valuesFrom(formData: FormData) {
  return {
    description: String(formData.get("description") ?? "").trim(),
    facilityNotes: String(formData.get("facilityNotes") ?? "").trim(),
    securityDetails: String(formData.get("securityDetails") ?? "").trim(),
    utilityDetails: String(formData.get("utilityDetails") ?? "").trim(),
    connectivityDetails: String(formData.get("connectivityDetails") ?? "").trim(),
    roomTypeName: String(formData.get("roomTypeName") ?? "").trim(),
    annualRentText: String(formData.get("annualRent") ?? "").trim(),
    amenityIds: formData
      .getAll("amenityIds")
      .map((value) => String(value).trim())
      .filter(Boolean),
    feeLabels: formData.getAll("feeLabel").map((value) => String(value).trim()),
    feeAmounts: formData
      .getAll("feeAmount")
      .map((value) => String(value).trim()),
  };
}

export async function savePropertyDetails(
  _previousState: FormActionState,
  formData: FormData,
): Promise<FormActionState> {
  const { provider, profile } = await requireLandlord();
  const propertyId = String(formData.get("propertyId") ?? "").trim();
  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const intent = String(formData.get("intent") ?? "save");

  if (!uuidPattern.test(propertyId)) {
    return { error: "Property could not be found. Refresh and try again." };
  }

  if (submissionId && !uuidPattern.test(submissionId)) {
    return { error: "This property details draft is invalid." };
  }

  const values = valuesFrom(formData);
  const reportedPhysicalRoomCount = parseLandlordReportedPhysicalRoomCount(
    formData.get("reportedPhysicalRoomCount"),
  );
  const annualRent = Number(values.annualRentText);
  const requiredFees = values.feeLabels.flatMap((label, index) => {
    const amountText = values.feeAmounts[index] ?? "";
    if (!label && !amountText) return [];
    return [{ label, amount: Number(amountText), required: true as const }];
  });
  const submittedPhotoPaths = formData
    .getAll("photoPaths")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const tooLong =
    values.description.length > 4000 ||
    values.facilityNotes.length > 4000 ||
    values.securityDetails.length > 2000 ||
    values.utilityDetails.length > 2000 ||
    values.connectivityDetails.length > 2000;
  const invalidAmenities = values.amenityIds.some(
    (amenityId) => !uuidPattern.test(amenityId),
  );
  const invalidFees =
    values.feeLabels.length !== values.feeAmounts.length ||
    values.feeLabels.some((label, index) => {
      const amountText = values.feeAmounts[index] ?? "";
      return (
        (label.length === 0) !== (amountText.length === 0) ||
        label.length > 120 ||
        (amountText.length > 0 &&
          (!Number.isFinite(Number(amountText)) || Number(amountText) < 0))
      );
    });

  if (
    tooLong ||
    invalidAmenities ||
    values.amenityIds.length > 100 ||
    new Set(values.amenityIds).size !== values.amenityIds.length ||
    reportedPhysicalRoomCount === null ||
    values.roomTypeName.length < 2 ||
    values.roomTypeName.length > 120 ||
    !values.annualRentText ||
    !Number.isFinite(annualRent) ||
    annualRent <= 0 ||
    invalidFees ||
    requiredFees.length > MAX_REQUIRED_FEES ||
    submittedPhotoPaths.length > 8 ||
    new Set(submittedPhotoPaths).size !== submittedPhotoPaths.length ||
    submittedPhotoPaths.some(
      (path) =>
        !submissionId ||
        !path.startsWith(`${propertyId}/${submissionId}/`) ||
        path.split("/").length !== 3,
    )
  ) {
    return {
      error:
        "Check the physical-room count, field lengths, room proposal, required fees, and selected amenities before saving.",
    };
  }

  const roomRangesEnabled = formData.get("roomRangesFeature") === "1";
  const roomRanges = roomRangesEnabled
    ? parseProposedRoomRanges(formData, reportedPhysicalRoomCount)
    : null;
  if (roomRanges?.error) return { error: roomRanges.error };

  if (!(await isReportedPhysicalRoomCountAvailable(provider.id))) {
    return {
      error: "Property details cannot be saved right now. Please try again later or contact De Crown Agency.",
    };
  }

  let photoPaths = submittedPhotoPaths;
  let currentSubmission:
    | Awaited<ReturnType<typeof getEditablePropertyDetailSubmission>>
    | null = null;

  if (submissionId) {
    try {
      currentSubmission = await getEditablePropertyDetailSubmission(
        propertyId,
        provider.id,
        submissionId,
      );
    } catch (error) {
      console.error("Saved property photos could not be loaded.", error);
      return {
        error: "The saved property photos could not be loaded. Please try again.",
      };
    }

    if (!currentSubmission) {
      return {
        error: "This draft is no longer editable. Refresh the page and try again.",
      };
    }

    if (
      submittedPhotoPaths.length !== currentSubmission.photo_paths.length ||
      submittedPhotoPaths.some((path) => !currentSubmission?.photo_paths.includes(path))
    ) {
      return {
        error: "Refresh the page to include the latest photos before saving.",
      };
    }

    photoPaths = currentSubmission.photo_paths;
  }

  if (intent === "submit" && !landlordPhone(profile?.phone)) return { error: submissionContactMessage };

  let savedSubmissionId: string;

  try {
    savedSubmissionId = await supabaseAuthenticatedRest<string>(
      roomRangesEnabled
        ? "rpc/save_property_details_with_room_ranges"
        : "rpc/save_property_details_draft_with_proposal",
      {
        method: "POST",
        body: JSON.stringify({
          p_property_id: propertyId,
          p_submission_id: submissionId || null,
          p_description: values.description,
          p_facility_notes: values.facilityNotes,
          p_security_details: values.securityDetails,
          p_utility_details: values.utilityDetails,
          p_connectivity_details: values.connectivityDetails,
          p_amenity_ids: values.amenityIds,
          p_photo_paths: photoPaths,
          p_room_type_name: values.roomTypeName,
          p_annual_rent: annualRent,
          p_required_fees: requiredFees,
          p_reported_physical_room_count: reportedPhysicalRoomCount,
          ...(roomRanges ? { p_room_ranges: roomRanges.ranges } : {}),
        }),
      },
    );
  } catch (error) {
    console.error("Property details draft could not be saved.", error);
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST202"/.test(error.message) &&
      error.message.includes("save_property_details_with_room_ranges")
    ) {
      return {
        error: "Suggested room ranges cannot be saved right now. Please try again later or contact De Crown Agency.",
      };
    }
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST202"/.test(error.message) &&
      error.message.includes("save_property_details_draft_with_proposal")
    ) {
      return {
        error: "Property details cannot be saved right now. Please try again later or contact De Crown Agency.",
      };
    }
    return {
      error: "Property details could not be saved. Check your entries and try again.",
    };
  }

  if (intent === "submit") {
    try {
      await supabaseAuthenticatedRest<string>("rpc/submit_property_details", {
        method: "POST",
        body: JSON.stringify({ p_submission_id: savedSubmissionId }),
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes("valid landlord phone")) return { error: submissionContactMessage };
      return {
        error: "Your draft was saved, but it could not be submitted. Try again.",
      };
    }

    redirect(
      detailsUrl(
        propertyId,
        "message",
        "Property details submitted to De Crown Agency for review.",
      ),
    );
  }

  redirect(
    detailsUrl(propertyId, "message", "Property details draft saved."),
  );
}
