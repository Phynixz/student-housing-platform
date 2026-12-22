"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireLandlord } from "@/lib/data/landlord-auth";
import { landlordPhone, contactMessage } from "@/lib/provider/contact";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

function settingsMessage(message: string) {
  return `/provider/settings?message=${encodeURIComponent(message)}`;
}

function settingsError(message: string) {
  return `/provider/settings?error=${encodeURIComponent(message)}`;
}

export async function updateProviderProfile(formData: FormData) {
  const { user } = await requireLandlord();

  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = landlordPhone(formData.get("phone"));

  if (fullName.length < 2 || fullName.length > 100) {
    redirect(
      settingsError("Enter a contact name between 2 and 100 characters."),
    );
  }

  if (!phone) redirect(settingsError(contactMessage));

  try {
    await supabaseSecretRest("rpc/save_landlord_contact", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ p_user: user.id, p_phone: phone, p_name: fullName, p_onboard: false }),
    });
  } catch {
    redirect(settingsError("Your profile could not be updated."));
  }

  revalidatePath("/provider/settings");
  revalidatePath("/list-property");
  redirect(settingsMessage("Contact details updated."));
}
