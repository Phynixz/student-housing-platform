import "server-only";

import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";

/**
 * Server-side guard for every landlord portal screen.
 *
 * Landlords and property managers monitor their own portfolio. Agents operate
 * assigned listings and are sent back to the listing workspace instead.
 */
export async function requireLandlord() {
  const { user, profile, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/provider");
  }

  if (!provider) {
    redirect("/provider/onboarding?next=/provider");
  }

  if (provider.provider_type === "agent") {
    redirect("/list-property");
  }

  return { user, profile, provider };
}
