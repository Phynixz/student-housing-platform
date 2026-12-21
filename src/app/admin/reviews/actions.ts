"use server";

import { adminRest as supabaseSecretRest } from "@/lib/admin/rest";
import { redirect } from "next/navigation";

import { getListingDetailStatuses, requireAdmin } from "@/lib/data/admin";
import { getAdminSession } from "@/lib/admin/admin-session";
import { listingReviewBlocker, listingSubmissionBlocker } from "@/lib/provider/listing-progress";
import { PROPERTY_DETAIL_STAGING_BUCKET, PROPERTY_IMAGE_BUCKET } from "@/lib/property-images";
import { copyStorageObject, getPrivateStorageObject } from "@/lib/supabase/secret-rest";
import { isMissingStorageObject } from "@/lib/supabase/storage-object-not-found";

function adminRedirect(
  message: string,
  result: "message" | "error" = "message",
  returnPath: "/admin/reviews" | "/admin/operations" = "/admin/reviews",
): never {
  const query = new URLSearchParams({ [result]: message });
  redirect(returnPath + "?" + query + "#action-feedback");
}

function adminError(message: string, returnPath?: "/admin/reviews" | "/admin/operations"): never {
  return adminRedirect(message, "error", returnPath);
}

async function publishApprovedPhotos(submissionId: string) {
  const rows = await supabaseSecretRest<
    Array<{ property_id: string; photo_paths: string[]; photos_published_at: string | null }>
  >(
    `property_detail_submissions?id=eq.${encodeURIComponent(submissionId)}&status=eq.approved&select=property_id,photo_paths,photos_published_at&limit=1`,
  );
  const submission = rows[0];
  if (!submission) {
    throw new Error("Approved property details submission not found.");
  }
  if (submission.photos_published_at) {
    return submission.property_id;
  }

  for (const path of submission.photo_paths) {
    if (!path.startsWith(`${submission.property_id}/${submissionId}/`) || path.split("/").length !== 3) {
      throw new Error("Approved photo path is invalid.");
    }
    const existing = await getPrivateStorageObject(PROPERTY_IMAGE_BUCKET, path);
    if (existing.ok) {
      await existing.body?.cancel();
      continue;
    }
    if (!(await isMissingStorageObject(existing))) {
      throw new Error(`Could not check published photo (${existing.status}).`);
    }
    await copyStorageObject(PROPERTY_DETAIL_STAGING_BUCKET, PROPERTY_IMAGE_BUCKET, path);
  }

  await supabaseSecretRest<string>("rpc/finish_property_detail_photo_publication", {
    method: "POST",
    body: JSON.stringify({ p_submission_id: submissionId }),
  });
  return submission.property_id;
}

export async function reviewPropertyDetails(formData: FormData) {
  await requireAdmin();

  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const requestedDecision = String(formData.get("decision") ?? "").trim();
  const verifyAndApprove = requestedDecision === "verify_and_approve";
  const decision = verifyAndApprove ? "approved" : requestedDecision;
  const notes = String(formData.get("notes") ?? "").trim();
  const capacityText = String(formData.get("roomCapacity") ?? "").trim();
  const roomCapacity = capacityText === "" ? null : Number(capacityText);
  const adminSession = await getAdminSession();
  const detailStatus = String(formData.get("detailStatus") ?? "");
  const detailOffset = String(formData.get("detailOffset") ?? "");
  const propertyId = String(formData.get("propertyId") ?? "");
  const reviewPropertyId = String(formData.get("reviewPropertyId") ?? "");

  function returnToDetailQueue(
    message: string,
    kind: "message" | "error" = "error",
    retryPhotos = false,
  ): never {
    const query = new URLSearchParams({ [kind]: message, feedbackSection: "property-details", queue: "property-details" });
    const filterPropertyId = retryPhotos ? reviewPropertyId : propertyId;
    if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(filterPropertyId))
      query.set("propertyId", filterPropertyId);
    if (retryPhotos) {
      query.set("detailStatus", "approved");
      query.set("record", submissionId);
    } else if (["pending_review", "approved", "changes_requested", "rejected"].includes(detailStatus)) {
      query.set("detailStatus", detailStatus);
    }
    if (!retryPhotos && /^[1-9]\d{0,7}$/.test(detailOffset)) query.set("detailOffset", detailOffset);
    redirect("/admin/reviews?" + query + "#action-feedback");
  }

  if (!submissionId || !["approved", "changes_requested", "rejected", "publish_listing"].includes(decision)) {
    returnToDetailQueue("Property details review could not be completed.");
  }

  if (["changes_requested", "rejected"].includes(decision) && notes.length < 5) {
    returnToDetailQueue("Add at least five characters of feedback before returning this submission.");
  }
  if (notes.length > 2000) {
    returnToDetailQueue("Feedback must be 2,000 characters or fewer.");
  }
  if (
    (decision === "approved" || decision === "publish_listing") &&
    roomCapacity !== null &&
    (!Number.isInteger(roomCapacity) || roomCapacity < 1 || roomCapacity > 20)
  ) {
    returnToDetailQueue("Choose a room capacity between 1 and 20 people.");
  }

  const reviewerEmail = adminSession?.email;
  if (!reviewerEmail) {
    returnToDetailQueue("Your agency session has expired. Sign in again to review this submission.");
  }

  if (
    (decision === "approved" || decision === "publish_listing") &&
    formData.get("roomProposalEditor") === "1"
  ) {
    const roomCodes = formData.getAll("roomCode").map((value) => String(value).trim());
    const unique = new Set(roomCodes.map((code) => code.toLowerCase()));
    let expectedCodes: unknown;
    try {
      expectedCodes = JSON.parse(String(formData.get("expectedRoomCodes") ?? "null"));
    } catch {
      returnToDetailQueue("Refresh the page before saving the room list.");
    }
    if (
      roomCodes.length > 500 ||
      roomCodes.some((code) => !code || code.length > 80) ||
      unique.size !== roomCodes.length ||
      !(
        expectedCodes === null ||
        (Array.isArray(expectedCodes) && expectedCodes.every((code) => typeof code === "string"))
      )
    ) {
      returnToDetailQueue("Give each room a unique name of up to 80 characters.");
    }
    if (decision === "publish_listing" && roomCodes.length > 0 && roomCapacity === null)
      returnToDetailQueue("Confirm the maximum number of students in each room before publishing.");
    try {
      const saved = await supabaseSecretRest<string>("rpc/set_admin_room_proposal", {
        method: "POST",
        body: JSON.stringify({
          p_submission_id: submissionId,
          p_expected: expectedCodes,
          p_codes: roomCodes,
          p_actor_email: reviewerEmail,
        }),
      });
      if (saved !== submissionId) throw new Error("Room proposal update returned an unexpected result.");
    } catch (error) {
      console.error("Room proposal update failed.");
      if (error instanceof Error && error.message.includes("The room list has changed."))
        returnToDetailQueue("The room list changed. Refresh the page and review it again.");
      returnToDetailQueue("The room list could not be saved. Refresh and try again.");
    }
  }

  if (verifyAndApprove) {
    let submission: { provider_id: string; status: string } | undefined;
    try {
      const rows = await supabaseSecretRest<Array<{ provider_id: string; status: string }>>(
        `property_detail_submissions?id=eq.${encodeURIComponent(submissionId)}&select=provider_id,status&limit=1`,
      );
      submission = rows[0];
    } catch {
      returnToDetailQueue("The landlord account could not be checked. Please try again.");
    }
    if (!submission || submission.status !== "pending_review") {
      returnToDetailQueue("This property submission is no longer awaiting review.");
    }
    await recordListingReview(
      "provider_verified",
      submission.provider_id,
      "Verified during property approval",
    );
  }

  if (decision !== "publish_listing") {
    try {
      await supabaseSecretRest<string>("rpc/review_property_details", {
        method: "POST",
        body: JSON.stringify({
          p_submission_id: submissionId,
          p_decision: decision,
          p_notes: notes,
          p_reviewer_email: reviewerEmail,
        }),
      });
    } catch (error) {
      console.error("Property details review failed.", error);
      returnToDetailQueue(
        verifyAndApprove
          ? "The landlord was verified, but the property could not be approved. Refresh the queue and try again."
          : "The property details could not be reviewed. Refresh the queue and try again.",
      );
    }
  }

  if (decision === "approved") {
    returnToDetailQueue("Property details approved. Review the listing and rooms before publishing.", "message", true);
  }

  if (decision === "publish_listing") {
    let approvedPropertyId: string;
    try {
      approvedPropertyId = await publishApprovedPhotos(submissionId);
    } catch (error) {
      console.error("Approved property photo publication failed.", error);
      returnToDetailQueue(
        "Details are approved, but photo publication is incomplete. Retry publication from the review queue.",
        "error",
        true,
      );
    }

    try {
      const publishedPropertyId = await supabaseSecretRest<string>("rpc/publish_property_with_rooms", {
        method: "POST",
        body: JSON.stringify({ p_submission_id: submissionId, p_notes: notes, p_capacity: roomCapacity }),
      });
      if (publishedPropertyId !== approvedPropertyId) {
        throw new Error("Publication returned an unexpected property.");
      }
    } catch (error) {
      console.error("Approved property listing publication failed.", error);
      const missingPublicationFunction =
        error instanceof Error &&
        /"code"\s*:\s*"PGRST202"/.test(error.message) &&
        error.message.includes("publish_property_with_rooms");
      const capacityRequired =
        error instanceof Error &&
        error.message.includes("Confirm the maximum occupants for the proposed rooms.");
      const conflictingRoom =
        error instanceof Error &&
        error.message.includes("An existing room conflicts with the approved room proposal.");
      const missingListingPhoto =
        error instanceof Error &&
        /"message"\s*:\s*"(?:The listing needs a photo|At least one photo is required)\."/.test(
          error.message,
        );
      const outdatedDescriptionRule =
        error instanceof Error &&
        /"message"\s*:\s*"(?:The listing needs a description of at least 20 characters and a photo|A description of at least 20 characters is required)\."/.test(
          error.message,
        );
      const landlordNotVerified =
        error instanceof Error && error.message.includes("The landlord must be verified before publication.");
      const missingRoomType =
        error instanceof Error &&
        error.message.includes("The property needs an approved room type before publication.");
      returnToDetailQueue(
        capacityRequired
          ? "Details are approved. Confirm how many people each proposed room can hold, then retry publication."
          : conflictingRoom
            ? "Details are approved, but an existing room differs from the proposal. Review the registered rooms before retrying."
            : missingPublicationFunction
              ? "Details are approved, but publication is temporarily unavailable. Contact the platform team."
              : outdatedDescriptionRule
                ? "Details are approved, but an outdated description requirement is blocking publication. Contact the platform team."
                : missingListingPhoto
                  ? "The details are approved, but the listing needs a photo. Ask the landlord to add one, then retry publication."
                  : landlordNotVerified
                    ? "Details are approved. Verify the landlord in the provider queue, then return here and retry publication."
                    : missingRoomType
                      ? "Details are approved. Add an approved room type in inventory, then return here and retry publication."
                      : "Details are approved, but publication could not be confirmed. Check the listing status, verify the landlord and listing requirements, then retry if needed.",
        "error",
        true,
      );
    }
  }

  returnToDetailQueue(
    decision === "publish_listing"
      ? "Property approved and published."
      : decision === "changes_requested"
        ? "Changes requested. The landlord can now revise and resubmit."
        : "Property details submission rejected.",
    "message",
  );
}

async function recordListingReview(
  action: "provider_verified" | "property_published" | "property_rejected",
  targetId: string,
  notes: string,
) {
  try {
    const result = await supabaseSecretRest<string>("rpc/record_listing_review", {
      method: "POST",
      body: JSON.stringify({
        p_action: action,
        p_target_id: targetId,
        p_notes: notes,
      }),
    });
    if (typeof result !== "string" || result.toLowerCase() !== targetId.toLowerCase()) {
      throw new Error("The review operation returned an unexpected target.");
    }
  } catch (error) {
    console.error("Listing review outcome could not be confirmed.", error);
    adminError("Could not confirm the review outcome. Check the status and audit history before retrying.");
  }
}

export async function verifyProvider(formData: FormData) {
  await requireAdmin();
  const providerId = String(formData.get("providerId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!providerId) {
    adminError("Provider could not be verified.");
  }

  await recordListingReview("provider_verified", providerId, notes);

  adminRedirect("Provider verified successfully.");
}

export async function verifyProviderForSubmission(formData: FormData) {
  await requireAdmin();
  const submissionId = String(formData.get("submissionId") ?? "");
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  if (!uuid.test(submissionId)) adminError("Property submission could not be found.");
  let submission: { provider_id: string; status: string } | undefined;
  try {
    const rows = await supabaseSecretRest<Array<{ provider_id: string; status: string }>>(
      `property_detail_submissions?id=eq.${encodeURIComponent(submissionId)}&select=provider_id,status&limit=1`,
    );
    submission = rows[0];
  } catch {
    adminError("The landlord account could not be checked. Please try again.");
  }
  if (
    !submission ||
    !uuid.test(submission.provider_id) ||
    !["pending_review", "approved"].includes(submission.status)
  ) {
    adminError("This property submission is no longer available for review.");
  }
  await recordListingReview("provider_verified", submission.provider_id, "Verified during property review");
  const params = new URLSearchParams({
    queue: "property-details",
    detailStatus: submission.status,
    record: submissionId,
    feedbackSection: "property-details",
    message: "Landlord verified. You can continue reviewing this property.",
  });
  redirect(`/admin/reviews?${params.toString()}#action-feedback`);
}

export async function approveProperty(formData: FormData) {
  await requireAdmin();
  const propertyId = String(formData.get("propertyId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!propertyId) {
    adminError("Property could not be approved.");
  }

  const properties = await supabaseSecretRest<
    Array<{
      id: string;
      provider_id: string;
      publication_status: string;
      description: string;
      property_images: Array<{ id: string }>;
      room_types: Array<{ id: string }>;
    }>
  >(
    `properties?id=eq.${encodeURIComponent(propertyId)}&select=id,provider_id,publication_status,description,property_images(id),room_types(id)&limit=1`,
  );

  const property = properties[0];

  if (!property || property.publication_status !== "pending_review") {
    adminError("This property is no longer awaiting review.");
  }

  const detailStatuses = await getListingDetailStatuses([propertyId]);
  const details = detailStatuses.get(propertyId);
  const detailBlocker = listingSubmissionBlocker({
    detailsAvailable: detailStatuses.has(propertyId),
    detailStatus: details?.status,
    photoPublicationPending: Boolean(details?.photo_paths.length && !details.photos_published_at),
  });
  if (detailBlocker) adminError(detailBlocker);

  const blocker = listingReviewBlocker(property.description, property.property_images.length);
  if (blocker === "photos") {
    adminError("The listing needs at least one photo. Return it to the landlord for correction.");
  }

  const providers = await supabaseSecretRest<Array<{ id: string; verification_status: string }>>(
    `providers?id=eq.${encodeURIComponent(property.provider_id)}&select=id,verification_status&limit=1`,
  );

  if (providers[0]?.verification_status !== "verified") {
    adminError("Verify the provider before publishing this property.");
  }

  await recordListingReview("property_published", propertyId, notes);

  adminRedirect(
    property.room_types.length
      ? "Property approved and published."
      : "Property published, but a room type is needed before students can find it.",
  );
}

export async function rejectProperty(formData: FormData) {
  await requireAdmin();
  const propertyId = String(formData.get("propertyId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!propertyId) {
    adminError("Property could not be rejected.");
  }

  if (notes.length < 5) {
    adminError("Add a short reason before rejecting the property.");
  }

  await recordListingReview("property_rejected", propertyId, notes);

  adminRedirect("Property rejected. The provider can revise and resubmit it.");
}

const allowedReportStatuses = ["reviewing", "resolved", "dismissed"] as const;

async function closeCase(
  kind: "report" | "support",
  id: string,
  status: string,
  form: FormData,
  path: "/admin/reviews" | "/admin/operations",
) {
  const note = String(form.get("resolutionNote") ?? "").trim();
  if (!note || note.length > 1000)
    adminError("Enter an internal resolution note of 1 to 1,000 characters.", path);
  const closed = await supabaseSecretRest<boolean>("rpc/close_admin_case", {
    method: "POST",
    body: JSON.stringify({ p_kind: kind, p_id: id, p_status: status, p_note: note }),
  });
  if (!closed) adminError("This case is no longer active.", path);
  adminRedirect((kind === "report" ? "Report " : "Support request ") + status + ".", "message", path);
}

export async function updatePropertyReportStatus(formData: FormData) {
  await requireAdmin("/admin/operations");

  const reportId = String(formData.get("reportId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim();
  const returnPath =
    String(formData.get("returnTo") ?? "") === "/admin/operations" ? "/admin/operations" : "/admin/reviews";

  if (!reportId || !allowedReportStatuses.includes(nextStatus as (typeof allowedReportStatuses)[number])) {
    adminError("Report status could not be updated.", returnPath);
  }

  if (nextStatus === "resolved" || nextStatus === "dismissed") {
    return closeCase("report", reportId, nextStatus, formData, returnPath);
  }

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    "reports?id=eq." + encodeURIComponent(reportId) + "&status=eq.open&select=id",
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ status: "reviewing", updated_at: new Date().toISOString() }),
    },
  );
  if (!rows.length) adminError("This case is no longer open.", returnPath);
  adminRedirect("Report moved to reviewing.", "message", returnPath);
}

const allowedSupportStatuses = ["in_progress", "resolved", "dismissed"] as const;

export async function updateSupportRequestStatus(formData: FormData) {
  await requireAdmin("/admin/operations");

  const requestId = String(formData.get("requestId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim();
  const returnPath =
    String(formData.get("returnTo") ?? "") === "/admin/operations" ? "/admin/operations" : "/admin/reviews";

  if (!requestId || !allowedSupportStatuses.includes(nextStatus as (typeof allowedSupportStatuses)[number])) {
    adminError("Support request could not be updated.", returnPath);
  }

  if (nextStatus === "resolved" || nextStatus === "dismissed") {
    return closeCase("support", requestId, nextStatus, formData, returnPath);
  }

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    "support_requests?id=eq." + encodeURIComponent(requestId) + "&status=eq.open&select=id",
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ status: "in_progress", updated_at: new Date().toISOString() }),
    },
  );
  if (!rows.length) adminError("This case is no longer open.", returnPath);
  adminRedirect("Support request moved to follow-up.", "message", returnPath);
}
