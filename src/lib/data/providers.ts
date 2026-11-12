import "server-only";

import { getCurrentAccount } from "@/lib/data/account";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import type { Tables } from "@/types/database";

export type Provider = Tables<"providers">;

export async function getCurrentProvider() {
  const { user, profile } = await getCurrentAccount();

  if (!user) {
    return { user: null, profile: null, provider: null };
  }

  const providers = await supabaseAuthenticatedRest<Provider[]>(
    `providers?profile_id=eq.${encodeURIComponent(user.id)}&select=*&limit=1`,
  );

  return {
    user,
    profile,
    provider: providers[0] ?? null,
  };
}
