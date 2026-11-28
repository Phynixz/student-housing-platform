"use server";

import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/data/admin";
import { getAdminSession } from "@/lib/admin/admin-session";
import {
  PROPERTY_DETAIL_STAGING_BUCKET,
  PROPERTY_IMAGE_BUCKET,
} from "@/lib/property-images";
import {
  copyStorageObject,
  getPrivateStorageObject,
  supabaseSecretRest,
} from "@/lib/supabase/secret-rest";

function adminRedirect(message: string, result: "message" | "error" = "message") {
  redirect(`/admin/reviews?${result}=${encodeURIComponent(message)}`);
}

function adminError(message: string) {
  adminRedirect(message, "error");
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
    return;
  }

  for (const path of submission.photo_paths) {
    if (
      !path.startsWith(`${submission.property_id}/${submissionId}/`) ||
      path.split("/").length !== 3
    ) {
      throw new Error("Approved photo path is invalid.");
    }
    const existing = await getPrivateStorageObject(PROPERTY_IMAGE_BUCKET, path);
    if (existing.ok) {
      await existing.body?.cancel();
      continue;
    }
    if (existing.status !== 404) {
      throw new Error(`Could not check published photo (${existing.status}).`);
    }
    await copyStorageObject(PROPERTY_DETAIL_STAGING_BUCKET, PROPERTY_IMAGE_BUCKET, path);
  }

  await supabaseSecretRest<string>("rpc/finish_property_detail_photo_publication", {
    method: "POST",
    body: JSON.stringify({ p_submission_id: submissionId }),
  });
}

export async function reviewPropertyDetails(formData: FormData) {
  await requireAdmin();

  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const adminSession = await getAdminSession();

  if (!submissionId || !["approved", "changes_requested", "rejected", "retry_photos"].includes(decision)) {
    adminError("Property details review could not be completed.");
  }

  if (["changes_requested", "rejected"].includes(decision) && notes.length < 5) {
    adminError("Add at least five characters of feedback before returning this submission.");
  }
  if (notes.length > 2000) {
    adminError("Feedback must be 2,000 characters or fewer.");
  }

  const reviewerEmail = adminSession?.email;
  if (!reviewerEmail) {
    adminError("Your agency session has expired. Sign in again to review this submission.");
  }

  if (decision !== "retry_photos") {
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
      adminError(
        "The property details could not be reviewed. Refresh the queue and try again.",
      );
    }
  }

  if (decision === "approved" || decision === "retry_photos") {
    try {
      await publishApprovedPhotos(submissionId);
    } catch (error) {
      console.error("Approved property photo publication failed.", error);
      adminError(
        "Details are approved, but photo publication is incomplete. Retry publication from the review queue.",
      );
    }
  }

  adminRedirect(
    decision === "approved" || decision === "retry_photos"
      ? "Property details approved and photos published."
      : decision === "changes_requested"
        ? "Changes requested. The landlord can now revise and resubmit."
        : "Property details submission rejected.",
  );
}

async function recordVerificationEvent(input: {
  adminUserId: null;
  action: string;
  notes?: string | null;
  propertyId?: string | null;
  providerId?: string | null;
}) {
  await supabaseSecretRest<Array<{ id: string }>>(
    "verification_events?select=id",
    {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({
        admin_user_id: input.adminUserId,
        action: input.action,
        notes: input.notes || null,
        property_id: input.propertyId || null,
        provider_id: input.providerId || null,
      }),
    },
  );
}

export async function verifyProvider(formData: FormData) {
  await requireAdmin();
  const providerId = String(formData.get("providerId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!providerId) {
    adminError("Provider could not be verified.");
  }

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    `providers?id=eq.${encodeURIComponent(providerId)}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ verification_status: "verified" }),
    },
  );

  if (rows.length === 0) {
    adminError("Provider could not be verified.");
  }

  await recordVerificationEvent({
    adminUserId: null,
    action: "provider_verified",
    notes,
    providerId,
  });

  adminRedirect("Provider verified successfully.");
}

export async function approveProperty(formData: FormData) {
  await requireAdmin();
  const propertyId = String(formData.get("propertyId") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!propertyId) {
    adminError("Property could not be approved.");
  }

  const properties = await supabaseSecretRest<
    Array<{ id: string; provider_id: string; publication_status: string }>
  >(
    `properties?id=eq.${encodeURIComponent(propertyId)}&select=id,provider_id,publication_status&limit=1`,
  );

  const property = properties[0];

  if (!property || property.publication_status !== "pending_review") {
    adminError("This property is no longer awaiting review.");
  }

  const providers = await supabaseSecretRest<
    Array<{ id: string; verification_status: string }>
  >(
    `providers?id=eq.${encodeURIComponent(property.provider_id)}&select=id,verification_status&limit=1`,
  );

  if (providers[0]?.verification_status !== "verified") {
    adminError("Verify the provider before publishing this property.");
  }

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    `properties?id=eq.${encodeURIComponent(propertyId)}&publication_status=eq.pending_review&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({
        publication_status: "published",
        verification_status: "verified",
        published_at: new Date().toISOString(),
      }),
    },
  );

  if (rows.length === 0) {
    adminError("Property could not be approved.");
  }

  await recordVerificationEvent({
    adminUserId: null,
    action: "property_published",
    notes,
    propertyId,
  });

  adminRedirect("Property approved and published.");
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

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    `properties?id=eq.${encodeURIComponent(propertyId)}&publication_status=eq.pending_review&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({
        publication_status: "rejected",
        verification_status: "rejected",
        published_at: null,
      }),
    },
  );

  if (rows.length === 0) {
    adminError("This property is no longer awaiting review.");
  }

  await recordVerificationEvent({
    adminUserId: null,
    action: "property_rejected",
    notes,
    propertyId,
  });

  adminRedirect("Property rejected. The provider can revise and resubmit it.");
}


const allowedReportStatuses = ["reviewing", "resolved", "dismissed"] as const;

export async function updatePropertyReportStatus(formData: FormData) {
  await requireAdmin();

  const reportId = String(formData.get("reportId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim();

  if (
    !reportId ||
    !allowedReportStatuses.includes(
      nextStatus as (typeof allowedReportStatuses)[number],
    )
  ) {
    adminError("Report status could not be updated.");
  }

  const reports = await supabaseSecretRest<
    Array<{ id: string; status: "open" | "reviewing" | "resolved" | "dismissed" }>
  >(
    `reports?id=eq.${encodeURIComponent(
      reportId,
    )}&select=id,status&limit=1`,
  );

  const report = reports[0];

  if (!report || report.status === "resolved" || report.status === "dismissed") {
    adminError("This report is no longer active.");
  }

  const rows = await supabaseSecretRest<Array<{ id: string }>>(
    `reports?id=eq.${encodeURIComponent(reportId)}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({
        status: nextStatus,
        updated_at: new Date().toISOString(),
      }),
    },
  );

  if (rows.length === 0) {
    adminError("Report status could not be updated.");
  }

  adminRedirect(
    nextStatus === "reviewing"
      ? "Report moved to reviewing."
      : nextStatus === "resolved"
        ? "Report marked resolved."
        : "Report dismissed.",
  );
}

const allowedSupportStatuses = ["in_progress", "resolved", "dismissed"] as const;

export async function updateSupportRequestStatus(formData: FormData) {
  await requireAdmin();

  const requestId = String(formData.get("requestId") ?? "").trim();
  const nextStatus = String(formData.get("status") ?? "").trim();

  if (
    !requestId ||
    !allowedSupportStatuses.includes(
      nextStatus as (typeof allowedSupportStatuses)[number],
    )
  ) {
    adminError("Support request could not be updated.");
  }

  const requests = await supabaseSecretRest<
    Array<{ id: string; status: "open" | "in_progress" | "resolved" | "dismissed" }>
  >(
    `support_requests?id=eq.${encodeURIComponent(
      requestId,
    )}&select=id,status&limit=1`,
  );

  const request = requests[0];
  const canUpdate =
    request?.status === "open" ||
    (request?.status === "in_progress" &&
      (nextStatus === "resolved" || nextStatus === "dismissed"));

  if (!request || !canUpdate) {
    adminError("This support request is no longer active.");
  }

  const updated = await supabaseSecretRest<Array<{ id: string }>>(
    `support_requests?id=eq.${encodeURIComponent(
      requestId,
    )}&status=eq.${request.status}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ status: nextStatus }),
    },
  );

  if (updated.length === 0) {
    adminError("Support request could not be updated.");
  }

  adminRedirect(
    nextStatus === "in_progress"
      ? "Support request assigned for follow-up."
      : nextStatus === "resolved"
        ? "Support request marked resolved."
        : "Support request dismissed.",
  );
}
