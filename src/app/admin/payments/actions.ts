"use server";

import { adminRest } from "@/lib/admin/rest";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";

function feedback(message: string, outcome: "message" | "error" = "error"): never {
  redirect("/admin/payments?" + new URLSearchParams({ [outcome]: message }) + "#action-feedback");
}

export async function configureProviderPaystackAccount(formData: FormData) {
  const staff = await requireAdmin("/admin/payments");
  const providerId = String(formData.get("providerId") ?? "").trim();
  const code = String(formData.get("subaccountCode") ?? "").trim();
  const status = String(formData.get("status") ?? "pending");
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(providerId))
    feedback("Provider could not be identified.");
  if (!/^ACCT_[A-Za-z0-9]+$/.test(code))
    feedback("Enter a valid Paystack subaccount code beginning with ACCT_.");
  if (!["pending", "active", "disabled"].includes(status)) feedback("Choose a valid payment-account status.");

  const providers = await adminRest<unknown[]>(
    "providers?id=eq." +
      providerId +
      "&provider_type=in.(landlord,property_manager)&verification_status=eq.verified&select=id&limit=1",
  ).catch(() => null);
  if (!providers) feedback("Could not check provider verification. Try again later.");
  if (!providers.length) feedback("Only verified landlords or property managers can receive payments.");
  try {
    const rows = await adminRest<unknown[]>(
      "provider_payment_accounts?on_conflict=provider_id&select=provider_id",
      {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=representation",
        body: JSON.stringify({
          provider_id: providerId,
          processor: "paystack",
          subaccount_code: code,
          status,
          updated_at: new Date().toISOString(),
          updated_by_staff: staff.email,
        }),
      },
    );
    if (rows.length !== 1) throw new Error("No record returned.");
  } catch (error) {
    const dbCode = error instanceof Error ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] : null;
    if (dbCode === "23505") feedback("That Paystack subaccount is already in use.");
    if (dbCode === "23514") feedback("The payment account failed validation. Check the code and status.");
    if (dbCode === "42501") feedback("The database denied this payment-account update.");
    feedback("Could not confirm the payment-account update. Refresh before trying again.");
  }
  revalidatePath("/admin/payments");
  revalidatePath("/account");
  feedback("Provider payment account updated.", "message");
}
