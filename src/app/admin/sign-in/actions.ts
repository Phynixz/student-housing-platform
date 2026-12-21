"use server";

import { recordActivity, recordFailure, observe } from "@/lib/admin/audit";
import { getAdminSession } from "@/lib/admin/admin-session";
import { createHash } from "node:crypto";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { canAccess, staffHome } from "@/lib/admin/permissions";
import { redirect } from "next/navigation";

import {
  clearAdminSession,
  completeStaffSetup,
  createAdminSession,
  verifyAdminCredentials,
} from "@/lib/admin/admin-session";
import { safeAdminNextPath } from "@/lib/supabase/auth-shared";

function signInError(message: string, next: string) {
  const params = new URLSearchParams({ error: message, next });
  return `/admin/sign-in?${params.toString()}`;
}

export async function adminSignIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const nextPath = safeAdminNextPath(formData.get("next"));

  const account = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  async function failure(reason: string) {
    await recordFailure("anonymous", "login", "staff_login", account, reason);
  }
  if (!email.trim() || !password) {
    await failure("Missing credentials");
    redirect(signInError("Enter your admin email and password.", nextPath));
  }

  let suspended = false;
  let valid;
  try {
    valid = await verifyAdminCredentials(email, password, () => {
      suspended = true;
    });
    if (valid !== null && (!valid?.id || !valid.email || !valid.role)) {
      throw new Error("Staff account lookup returned an incompatible result.");
    }
  } catch {
    await failure("Credential lookup failed");
    console.error("Staff credential lookup failed.");
    redirect(signInError("Sign-in is temporarily unavailable. Please try again later.", nextPath));
  }
  const allowed = await supabaseSecretRest<boolean>("rpc/record_staff_login", {
    method: "POST",
    body: JSON.stringify({ p_key: account, p_valid: Boolean(valid) }),
  }).catch(() => null);
  if (suspended)
    await recordFailure("anonymous", "suspended_login", "staff_login", account, "Disabled account");
  else if (!allowed || !valid)
    await failure(
      allowed === null ? "Login unavailable" : !allowed ? "Account locked" : "Credentials rejected",
    );
  if (allowed === null)
    redirect(signInError("Sign-in is temporarily unavailable. Please try again later.", nextPath));
  if (!allowed) redirect(signInError("Too many failed attempts. Try again in 15 minutes.", nextPath));
  if (!valid) redirect(signInError("Email or password is incorrect.", nextPath));
  if (valid.must_reset) {
    const replacement = String(formData.get("replacement") ?? "");
    if (!replacement) redirect("/admin/sign-in?setup=1");
    if (replacement.trim().length < 16 || replacement.length > 128 || replacement === password) {
      await recordFailure(valid.email, "password_set", "agency_staff", valid.id, "Replacement rejected");
      redirect(signInError("Choose a different password of 16 to 128 characters.", nextPath) + "&setup=1");
    }
    if (!(await completeStaffSetup(valid, replacement).catch(() => false))) {
      await recordFailure(valid.email, "password_set", "agency_staff", valid.id, "Setup failed");
      redirect(signInError("Setup failed. Request a fresh temporary password.", nextPath));
    }
    redirect("/admin/sign-in?message=Password+set.+Sign+in+with+your+new+password.");
  }

  let destination = nextPath;
  try {
    const role = await createAdminSession(valid);
    await observe(valid.email, "login", "agency_staff", valid.id, "success");
    if (!canAccess(role, nextPath)) destination = staffHome(role);
  } catch {
    await clearAdminSession();
    await failure("Session creation failed");
    redirect(signInError("Sign-in is temporarily unavailable. Please try again later.", nextPath));
  }
  redirect(destination);
}

export async function adminSignOut() {
  try {
    const staff = await getAdminSession();
    if (staff) await recordActivity(staff.email, "logout", "agency_staff", staff.id, "success");
  } catch {
    console.error("Staff logout audit unavailable.");
  } finally {
    await clearAdminSession();
  }
  redirect("/admin/sign-in?message=You+have+signed+out.");
}
