"use server";

import { recordFailure } from "@/lib/admin/audit";
import { redirect } from "next/navigation";
import { hashStaffPassword } from "@/lib/admin/admin-session";
import { adminRest } from "@/lib/admin/rest";
import { isStaffRole } from "@/lib/admin/permissions";
import { emailValidationError, normalizeEmail } from "@/lib/auth/email-validation";
import { requireAdmin } from "@/lib/data/admin";

const path = "/admin/staff";
function fail(message: string): never {
  redirect(path + "?error=" + encodeURIComponent(message));
}

export async function manageStaff(form: FormData) {
  const owner = await requireAdmin(path);
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 5 || reason.length > 500) {
    await recordFailure(owner.email, "validation", "agency_staff", "unknown", "Missing access change reason");
    fail("Provide a reason for this access change.");
  }
  async function invalid(message: string): Promise<never> {
    await recordFailure(owner.email, "validation", "agency_staff", "unknown", message);
    fail(message);
  }
  const operation = String(form.get("operation"));
  const role = String(form.get("role"));
  const version = String(form.get("version"));
  const temporary = String(form.get("temporary") ?? "");
  const invite = operation === "invite";
  const body: Record<string, string | boolean> = {};
  if (invite) {
    const email = normalizeEmail(form.get("email"));
    const name = String(form.get("name") ?? "").trim();
    if (emailValidationError(email) || !/^[!-~]+@[!-~]+$/.test(email) || !name || name.length > 120)
      return invalid("Check the staff name and email address.");
    Object.assign(body, { email, full_name: name, invited_by: owner.email });
  } else if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(version))
    return invalid("Reload the staff list and try again.");
  if (invite || operation === "role") {
    if (!isStaffRole(role)) return invalid("Select a staff role.");
    body.role = role;
  }
  if (invite || operation === "reset") {
    if (temporary.trim().length < 16 || temporary.length > 128)
      return invalid("Use a temporary password of 16 to 128 characters.");
    body.password_hash = await hashStaffPassword(temporary);
    body.must_reset = true;
  } else if (operation === "disable" || operation === "enable") {
    body.status = operation === "disable" ? "disabled" : "active";
  } else if (operation !== "role") return invalid("Unknown staff action.");
  const rows = await adminRest<{ id: string }[]>(
    "agency_staff?select=id" + (invite ? "" : "&session_version=eq." + version),
    {
      reason,
      method: invite ? "POST" : "PATCH",
      prefer: "return=representation",
      body: JSON.stringify(body),
    },
  ).catch((error: unknown) => {
    if (error instanceof Error && error.message.includes("23505"))
      fail("That email already belongs to a staff account.");
    fail("Access could not be changed. Refresh the staff list and try again.");
  });
  if (rows.length !== 1) fail("This account changed. Review it again.");
  redirect(
    path +
      "?message=" +
      encodeURIComponent(
        invite || operation === "reset"
          ? "Temporary password saved. Share it privately with the staff member."
          : "Staff access updated. Previous sessions have ended.",
      ),
  );
}
