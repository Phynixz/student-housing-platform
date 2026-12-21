import "server-only";
import { redirect } from "next/navigation";
import { recordFailure } from "@/lib/admin/audit";
export async function financialReason(form: FormData, email: string, field = "reason") {
  const reason = String(form.get(field) ?? "").trim();
  if (reason.length < 5 || reason.length > (field === "feedback" ? 1000 : 500)) {
    await recordFailure(email, "validation", "financial_operation", "unknown", "Explanation required");
    redirect("/admin/payments?error=Enter+a+reason+of+at+least+five+characters.");
  }
  return reason;
}
