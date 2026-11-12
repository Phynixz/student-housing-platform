"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

function settingsMessage(message: string) {
  return `/provider/settings?message=${encodeURIComponent(message)}`;
}

function settingsError(message: string) {
  return `/provider/settings?error=${encodeURIComponent(message)}`;
}

export async function updateProviderProfile(formData: FormData) {
  const { user, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/provider/settings");
  }

  if (!provider) {
    redirect("/provider/onboarding?next=/provider/settings");
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();

  if (fullName.length < 2 || fullName.length > 100) {
    redirect(
      settingsError("Enter a contact name between 2 and 100 characters."),
    );
  }

  if (phone) {
    const digits = phone.replace(/\D/g, "");

    if (
      !/^[+\d()\s.-]+$/.test(phone) ||
      digits.length < 7 ||
      digits.length > 20
    ) {
      redirect(settingsError("Enter a valid phone number."));
    }
  }

  try {
    const rows = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      `profiles?id=eq.${encodeURIComponent(user.id)}&select=id`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          full_name: fullName,
          phone: phone || null,
        }),
      },
    );

    if (rows.length === 0) {
      redirect(settingsError("Your profile could not be updated."));
    }
  } catch {
    redirect(settingsError("Your profile could not be updated."));
  }

  revalidatePath("/provider/settings");
  revalidatePath("/list-property");
  redirect(settingsMessage("Contact details updated."));
}
