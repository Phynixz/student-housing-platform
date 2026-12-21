"use server";
import { recordFailure } from "@/lib/admin/audit";
import { financialReason } from "@/lib/admin/finance";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
const path = "/admin/payments";
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
function result(message: string, ok = false): never {
  redirect(path + "?" + new URLSearchParams({ [ok ? "message" : "error"]: message }) + "#financial-review");
}
async function invalid(email: string, entity: string, message: string): Promise<never> {
  await recordFailure(email, "validation", entity, "unknown", message);
  result(message);
}
function hundredths(input: FormDataEntryValue | null) {
  const value = String(input ?? "").trim();
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ""] = value.split(".");
  return Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
}
export async function draftTerms(form: FormData) {
  const actor = await requireAdmin(path);
  if (actor.role !== "owner")
    return invalid(actor.email, "agency_payment_terms", "Only owners can change commission terms.");
  const reason = await financialReason(form, actor.email);
  const provider = String(form.get("provider")),
    bearer = String(form.get("bearer")),
    base = String(form.get("base"));
  const minimum = form.get("bandMin") ? hundredths(form.get("bandMin")) : null;
  const maximum = form.get("bandMax") ? hundredths(form.get("bandMax")) : null;
  if (
    (form.get("bandMin") && minimum === null) ||
    (form.get("bandMax") && maximum === null) ||
    (minimum === null) !== (maximum === null) ||
    (minimum !== null && maximum !== null && minimum >= maximum)
  )
    return invalid(actor.email, "agency_payment_terms", "Enter both band limits in increasing order.");
  const bps = hundredths(form.get("commission")),
    fee = hundredths(form.get("fee"));
  if (
    !uuid.test(provider) ||
    bps === null ||
    fee === null ||
    bps > 10000 ||
    bearer !== "account" ||
    !["rent", "subtotal"].includes(base)
  )
    return invalid(actor.email, "agency_payment_terms", "Check the provider and proposed terms.");
  try {
    const verified = await adminRest<unknown[]>(
      "providers?select=id&provider_type=in.(landlord,property_manager)&verification_status=eq.verified&id=eq." +
        provider,
    );
    if (!verified.length) {
      await recordFailure(
        actor.email,
        "draft_terms",
        "agency_payment_terms",
        provider,
        "Provider not verified",
      );
      throw new Error();
    }
    await adminRest("agency_payment_terms", {
      reason,
      auditId: provider,
      method: "POST",
      body: JSON.stringify({
        provider_id: provider,
        commission_bps: bps,
        band_min_kobo: minimum,
        band_max_kobo: maximum,
        service_fee_kobo: fee,
        bearer,
        commission_base: base,
      }),
    });
  } catch {
    result("Unable to save this draft. Check provider verification.");
  }
  result("Draft saved. Checkout remains unchanged.", true);
}
export async function reviewFinance(form: FormData) {
  const actor = await requireAdmin(path);
  const id = String(form.get("id")),
    status = String(form.get("status")),
    feedback = String(form.get("feedback") ?? "").trim();
  const previous = String(form.get("previous"));
  if (
    !uuid.test(id) ||
    !["open", "reviewing"].includes(previous) ||
    !(status === "closed" || (previous === "open" && status === "reviewing")) ||
    feedback.length < 5 ||
    feedback.length > 1000
  )
    return invalid(actor.email, "financial_cases", "Check the review and response.");
  await financialReason(form, actor.email, "feedback");
  const changed = await adminRest<unknown[]>(
    "financial_cases?select=id&kind=neq.refund&id=eq." + id + "&status=eq." + previous,
    {
      method: "PATCH",
      reason: feedback,
      prefer: "return=representation",
      body: JSON.stringify({ status, feedback }),
    },
  ).catch(() => []);
  if (!changed.length) result("The case could not be updated. Refresh before trying again.");
  result("Review recorded. Booking and payment status are unchanged.", true);
}

export async function recordProviderEntry(form: FormData) {
  const actor = await requireAdmin(path);
  const reason = await financialReason(form, actor.email);
  const [provider, property] = String(form.get("target")).split("/");
  const kind = String(form.get("kind")),
    reference = String(form.get("reference") ?? "").trim(),
    date = String(form.get("date"));
  const amount = hundredths(form.get("amount"));
  if (
    !uuid.test(provider) ||
    !uuid.test(property) ||
    !amount ||
    reference.length < 4 ||
    reference.length > 120 ||
    !["settlement", "reserve_credit"].includes(kind) ||
    !form.has("verified")
  )
    return invalid(actor.email, "provider_ledger", "Check the property, amount and statement reference.");
  const entry = await adminRest<string>("rpc/record_provider_entry", {
    reason,
    auditId: property,
    method: "POST",
    body: JSON.stringify({
      p_provider: provider,
      p_property: property,
      p_kind: kind,
      p_amount: amount,
      p_reference: reference,
      p_date: date,
    }),
  }).catch(() => null);
  if (!entry)
    result("Entry could not be saved. Check for a duplicate reference, future date or insufficient reserve.");
  result("Recorded the statement entry. No funds were moved.", true);
}
