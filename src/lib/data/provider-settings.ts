import "server-only";

import { getCurrentProvider } from "@/lib/data/providers";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface ProviderPaymentAccountSummary {
  subaccount_code: string;
  status: string;
  processor: string;
  updated_at: string;
}

export async function getProviderSettings() {
  const { user, profile, provider } = await getCurrentProvider();

  if (!provider) {
    return { user, profile, provider: null, paymentAccount: null };
  }

  let paymentAccount: ProviderPaymentAccountSummary | null = null;

  try {
    const rows = await supabaseAuthenticatedRest<
      ProviderPaymentAccountSummary[]
    >(
      `provider_payment_accounts?provider_id=eq.${encodeURIComponent(
        provider.id,
      )}&select=subaccount_code,status,processor,updated_at&limit=1`,
    );

    paymentAccount = rows[0] ?? null;
  } catch {
    // Payout details are managed by admins and may not be readable by the provider.
  }

  return { user, profile, provider, paymentAccount };
}
