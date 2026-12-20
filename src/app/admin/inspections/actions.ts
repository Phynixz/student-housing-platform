"use server";

import { adminRest as supabaseSecretRest } from "@/lib/admin/rest";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";

function feedback(kind: "message" | "error", message: string): never {
  redirect(`/admin/inspections?${new URLSearchParams({ [kind]: message })}#action-feedback`);
}

export async function updateInspectionStatus(formData: FormData) {
  await requireAdmin("/admin/inspections");
  const id = String(formData.get("requestId") ?? "");
  const previous = String(formData.get("previousStatus") ?? "");
  const updatedAt = String(formData.get("updatedAt") ?? "");
  const next = String(formData.get("status") ?? "");
  const allowed =
    (previous === "requested" && ["confirmed", "declined"].includes(next)) ||
    (previous === "confirmed" && ["completed", "declined"].includes(next));
  if (
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ||
    !allowed ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(updatedAt)
  ) {
    feedback("error", "This inspection could not be updated. Refresh and try again.");
  }

  let rows: Array<{ id: string }>;
  try {
    rows = await supabaseSecretRest<Array<{ id: string }>>(
      `inspection_requests?id=eq.${encodeURIComponent(id)}&status=eq.${previous}&updated_at=eq.${encodeURIComponent(updatedAt)}&select=id`,
      { method: "PATCH", prefer: "return=representation", body: JSON.stringify({ status: next }) },
    );
  } catch (error) {
    console.error("Inspection status update failed.", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    feedback("error", "The inspection could not be updated. Please try again.");
  }
  if (rows.length !== 1)
    feedback("error", "This request has changed. Refresh and review the latest details.");
  revalidatePath("/admin/inspections");
  revalidatePath("/account/inspections");
  revalidatePath("/provider", "layout");
  feedback("message", `Inspection ${next}.`);
}
