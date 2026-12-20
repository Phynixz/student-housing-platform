"use server";

import { canAccess, staffHome } from "@/lib/admin/permissions";
import { redirect } from "next/navigation";

import {
  clearAdminSession,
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

  if (!email.trim() || !password) {
    redirect(signInError("Enter your admin email and password.", nextPath));
  }

  const valid = verifyAdminCredentials(email, password);
  if (!valid) {
    const configured = process.env.ADMIN_STAFF_JSON ||
      process.env.ADMIN_LOGIN_EMAIL?.trim() &&
      process.env.ADMIN_LOGIN_PASSWORD;
    redirect(
      signInError(
        configured
          ? "Email or password is incorrect."
          : "Sign-in is temporarily unavailable. Please try again later.",
        nextPath,
      ),
    );
  }

  let destination = nextPath;
  try {
    const role = await createAdminSession(email);
    if (!canAccess(role, nextPath)) destination = staffHome(role);
  } catch {
    console.error("Admin session creation failed.");
    redirect(signInError("Sign-in is temporarily unavailable. Please try again later.", nextPath));
  }
  redirect(destination);
}

export async function adminSignOut() {
  await clearAdminSession();
  redirect("/admin/sign-in?message=You+have+signed+out.");
}
