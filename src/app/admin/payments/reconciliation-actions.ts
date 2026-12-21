"use server";

import { financialReason } from "@/lib/admin/finance";
import { recordFailure } from "@/lib/admin/audit";
import { adminRest } from "@/lib/admin/rest";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/data/admin";
import { verifyAndAllocateExactRoom } from "@/lib/payments/exact-room";

export async function reconcileRoomPayment(formData: FormData) {
  const staff = await requireAdmin("/admin/payments");
  const reference = formData.get("reference");
  if (typeof reference !== "string" || !/^dccr_[a-f0-9]{32}$/.test(reference)) {
    await recordFailure(staff.email, "validation", "payment_retries");
    redirect("/admin/payments?error=Invalid+payment+reference#action-feedback");
  }
  const reason = await financialReason(formData, staff.email);
  async function recordRetry(action: string) {
    await adminRest("audit_events", {
      method: "POST",
      reason,
      body: JSON.stringify({ actor: staff.email, entity: "payment_retries", record_id: reference, action }),
    }).catch(()=>console.error("Payment retry audit unavailable.",{action}));
  }
  await recordRetry("started");
  let outcome: "message" | "error" = "message";
  let message: string;
  let retryStatus = "verification_error";
  try {
    const result = await verifyAndAllocateExactRoom(reference, { admin: true, reason });
    retryStatus = result.status;
    message =
      result.status === "cancelled" ? "The agency has already cancelled this booking." : result.status === "allocated"
        ? "Payment verified and exact room allocated."
        : result.status === "failed"
          ? "Payment failure verified. The hold was released; the student can check room availability again."
          : result.status === "allocation_pending"
            ? "Payment verified; exact-room allocation still needs reconciliation."
            : "Payment remains unresolved; its reservation is protected.";
  } catch (error) {
    console.error("Admin payment reconciliation failed.", { reference, error });
    outcome = "error";
    message = "Reconciliation could not be completed. The reservation remains protected where applicable.";
  }
  await recordRetry(retryStatus);
  redirect(`/admin/payments?${new URLSearchParams({ [outcome]: message })}#action-feedback`);
}
