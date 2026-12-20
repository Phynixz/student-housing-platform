"use server";

import { redirect } from "next/navigation";
import { supportStaff } from "@/lib/admin/admin-session";
import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";

export async function handleCase(form: FormData) {
  await requireAdmin("/admin/operations");
  const id = String(form.get("id"));
  const action = form.get("action");
  const staff = String(form.get("staff") ?? "");
  const cost = String(form.get("approvedCost") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  let success = false;
  try {
    if (!/^[a-f\d-]{36}$/i.test(id)) throw new Error();
    if (action === "assign" && (await supportStaff()).includes(staff)) {
      await adminRest("support_assignments", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify({ request_id: id, staff }),
      });
      success = true;
    } else if (action === "reply" && message && message.length <= 2000) {
      await adminRest("support_messages", {
        method: "POST",
        body: JSON.stringify({ request_id: id, sender: "agency", message }),
      });
      success = true;
    } else if (
      action === "maintenance" &&
      message &&
      message.length <= 1000 &&
      staff &&
      staff.length <= 120
    ) {
      if (cost && !/^\d{1,10}(\.\d{1,2})?$/.test(cost)) throw new Error();
      const states = ["reported", "assessed", "in_progress", "completed"];
      const index = states.indexOf(String(form.get("previous")));
      if (index < 0 || index >= 3) throw new Error();
      const rows = await adminRest<unknown[]>(
        "maintenance_requests?id=eq." + id + "&status=eq." + states[index] + "&select=id",
        {
          method: "PATCH",
          prefer: "return=representation",
          body: JSON.stringify({
            status: states[index + 1],
            assigned_to: staff,
            progress: message,
            ...(cost ? { approved_cost_naira: cost } : {}),
          }),
        },
      );
      success = rows.length === 1;
    }
  } catch {
    success = false;
  }
  redirect(
    "/admin/operations?" +
      (success ? "message=Update+saved." : "error=Could+not+save.+Check+the+case+and+try+again.") +
      "#action-feedback",
  );
}
