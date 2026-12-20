"use server";
import { redirect } from "next/navigation";
import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";

export async function decideApplication(form: FormData) {
  await requireAdmin("/admin/applications");
  const id = String(form.get("id"));
  const file = String(form.get("file") ?? "");
  const status = String(form.get("status"));
  const feedback = String(form.get("feedback") ?? "").trim();
  const choices = file
    ? ["approved", "changes_requested", "rejected"]
    : ["eligible", "ineligible", "changes_requested"];
  if (!feedback || feedback.length > 1000 || !choices.includes(status))
    redirect("/admin/applications?error=Choose+a+decision+and+add+feedback.");
  const saved = await adminRest<boolean>("rpc/decide_evidence", {
    method: "POST",
    body: JSON.stringify({
      p_application: id,
      p_file: file || null,
      p_version: form.get("version"),
      p_status: status,
      p_feedback: feedback,
    }),
  }).catch(() => false);
  redirect(
    "/admin/applications?" +
      (saved
        ? "message=Review+recorded."
        : "error=Refresh+the+application.+Approval+requires+an+approved+passport+and+all+current+evidence."),
  );
}
