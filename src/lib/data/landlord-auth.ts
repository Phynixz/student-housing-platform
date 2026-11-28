import "server-only";

import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";

/**
 * Server-side guard for every landlord portal screen.
 *
 * Landlords and property managers use the same property-scoped oversight
 * portal. Marketplace agents are not agency staff and have no landlord access.
 */
export async function requireLandlord() {
  const { user, profile, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/provider");
  }

  if (!provider) {
    redirect("/provider/onboarding?next=/provider");
  }

  if (
    profile?.role !== "provider" ||
    !["landlord", "property_manager"].includes(provider.provider_type)
  ) {
    redirect("/");
  }

  return { user, profile, provider };
}

export async function rejectLandlordOperation(message: string): Promise<never> {
  await requireLandlord();
  redirect(`/provider/properties?error=${encodeURIComponent(message)}`);
}
