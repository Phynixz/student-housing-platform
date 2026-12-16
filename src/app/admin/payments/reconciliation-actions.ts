"use server";

import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/data/admin";
import { verifyAndAllocateExactRoom } from "@/lib/payments/exact-room";

export async function reconcileRoomPayment(formData: FormData) {
  await requireAdmin("/admin/payments");
  const reference = formData.get("reference");
  if (typeof reference !== "string" || !/^dccr_[a-f0-9]{32}$/.test(reference)) {
    redirect("/admin/payments?error=Invalid+payment+reference#action-feedback");
  }
  let outcome: "message" | "error" = "message";
  let message: string;
  try {
    const result = await verifyAndAllocateExactRoom(reference, { admin: true });
    message = result.status === "allocated"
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
  redirect(`/admin/payments?${new URLSearchParams({ [outcome]: message })}#action-feedback`);
}
