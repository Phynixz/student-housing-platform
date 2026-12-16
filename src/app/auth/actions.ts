"use server";

import { redirect } from "next/navigation";

import { signOutCurrentUser } from "@/lib/supabase/auth-server";
import { safeNextPath } from "@/lib/supabase/auth-shared";

export async function signOut() {
  await signOutCurrentUser();
  redirect("/");
}

export async function signOutAndContinue(formData: FormData) {
  const nextPath = safeNextPath(formData.get("next"));
  await signOutCurrentUser();
  redirect(nextPath);
}
