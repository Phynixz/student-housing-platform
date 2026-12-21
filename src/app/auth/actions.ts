"use server";

import { accountEvent } from "@/lib/admin/audit";
import { getCurrentAccount } from "@/lib/data/account";
import { redirect } from "next/navigation";

import { signOutCurrentUser } from "@/lib/supabase/auth-server";
import { safeNextPath } from "@/lib/supabase/auth-shared";

export async function signOut() {
  await endSession();
  redirect("/");
}

export async function signOutAndContinue(formData: FormData) {
  const nextPath = safeNextPath(formData.get("next"));
  await endSession();
  redirect(nextPath);
}

async function endSession() {
  const userId = await getCurrentAccount()
    .then((account) => account.user?.id)
    .catch(() => undefined);
  try {
    await signOutCurrentUser();
  } catch (error) {
    await accountEvent("logout", false, userId);
    throw error;
  }
  await accountEvent("logout", true, userId);
}
