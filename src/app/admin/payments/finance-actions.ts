"use server";
import { recordFailure } from "@/lib/admin/audit";
import { financialReason } from "@/lib/admin/finance";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
const path = "/admin/payments";
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
function result(message: string, ok = false, view = "cancellations"): never {
  redirect(path + "?" + new URLSearchParams({ view, [ok ? "message" : "error"]: message }) + "#financial-review");
}
async function invalid(email: string, entity: string, message: string): Promise<never> {
  await recordFailure(email, "validation", entity, "unknown", message);
  result(message, false, entity === "provider_ledger" ? "settlements" : ["commission_bands","configure_finances"].includes(entity) ? "settings" : "cancellations");
}
function hundredths(input: FormDataEntryValue | null) {
  const value = String(input ?? "").trim();
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ""] = value.split(".");
  return Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
}
export async function configureFinances(form: FormData) {
  const actor = await requireAdmin(path);
  if (actor.role !== "owner")
    return invalid(actor.email, "commission_bands", "Only owners can change financial terms.");
  const reason = await financialReason(form, actor.email);
  const kind = String(form.get("kind")),
    rate = hundredths(form.get("rate")),
    revision = form.get("revision") ? Number(form.get("revision")) : null;
  const min = hundredths(form.get("min")),
    max = form.get("max") ? hundredths(form.get("max")) : null;
  const terms = String(form.get("terms") ?? "").trim();
  if (
    !["band", "reserve"].includes(kind) ||
    rate === null ||
    rate > 10000 ||
    (revision !== null && (!Number.isSafeInteger(revision) || revision <= 0)) ||
    (kind === "band" &&
      (!rate ||
        min === null ||
        (form.get("max") && (max === null || max <= min)) ||
        !["true", "false"].includes(String(form.get("enabled"))))) ||
    (kind === "reserve" && (!revision || terms.length < 5 || terms.length > 1500))
  )
    return invalid(actor.email, "configure_finances", "Check the percentage, limits and terms.");
  try {
    await adminRest("rpc/configure_finances", {
      reason,
      method: "POST",
      body: JSON.stringify({
        p_kind: kind,
        p_revision: revision,
        p_rate: rate,
        ...(kind === "band"
          ? {
              p_effective: form.get("effective"),
              p_min: min,
              p_max: max,
              p_enabled: form.get("enabled") === "true",
            }
          : { p_terms: terms }),
      }),
    });
  } catch {
    result("Unable to save. Check for overlapping bands, past dates or a newer revision.",false,"settings");
  }
  result(
    kind === "band"
      ? "Schedule saved. Existing quotes stay unchanged."
      : "Terms saved. Maintenance reserves remain disabled.",
    true, "settings",
  );
}

export async function openFailure(form: FormData) {
  const actor = await requireAdmin(path);
  const reason = await financialReason(form, actor.email),
    booking = String(form.get("booking")),
    cause = String(form.get("cause"));
  if (!uuid.test(booking) || !["landlord_failure", "agency_failure"].includes(cause))
    return invalid(actor.email, "financial_cases", "Check the booking and cause.");
  try {
    await adminRest("rpc/request_cancellation", {
      method: "POST",
      reason,
      auditId: booking,
      body: JSON.stringify({ p_booking: booking, p_reason: reason, p_cause: cause }),
    });
  } catch {
    result("Check the booking and any existing requests.");
  }
  result("Cancellation review opened. The student has been notified.", true);
}

export async function decideCancellation(form: FormData) {
  const actor = await requireAdmin(path);
  if (actor.role !== "owner")
    return invalid(actor.email, "financial_cases", "Only owners may approve or reject cancellations.");
  const reason = await financialReason(form, actor.email),
    id = String(form.get("id")),
    manual = form.get("manual") ? hundredths(form.get("manual")) : null;
  if (!uuid.test(id) || !form.has("confirmed") || (form.get("manual") && manual === null))
    return invalid(actor.email, "financial_cases", "Check the amount and confirm your decision.");
  try {
    await adminRest("rpc/decide_cancellation", {
      method: "POST",
      reason,
      auditId: id,
      body: JSON.stringify({
        p_case: id,
        p_decision: form.get("decision"),
        p_cause: form.get("cause"),
        p_arrival: form.get("arrival"),
        p_manual: manual,
        p_evidence: reason,
        p_feedback: String(form.get("feedback") ?? "").trim(),
        p_previous: form.get("previous"),
      }),
    });
  } catch {
    result(
      "Decision declined. Refresh the case, check payment reconciliation and enter a manual amount only for manual reviews.",
    );
  }
  result("Decision recorded and student notified. No money was sent.", true);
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
    "financial_cases?select=id&kind=" +
      (status === "closed" ? "not.in.(refund,cancellation)" : "neq.refund") +
      "&id=eq." +
      id +
      "&status=eq." +
      previous,
    {
      method: "PATCH",
      reason: feedback,
      prefer: "return=representation",
      body: JSON.stringify({ status, feedback }),
    },
  ).catch(() => []);
  if (!changed.length) result("The case could not be updated. Refresh before trying again.",false,"disputes");
  result("Review recorded. Booking and payment status are unchanged.", true,"disputes");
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
    kind !== "settlement" ||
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
  if (!entry) result("Entry could not be saved. Check for a duplicate reference or future date.",false,"settlements");
  result("Recorded the statement entry. No funds were moved.", true,"settlements");
}

export async function confirmCheckIn(form: FormData) {
  const actor = await requireAdmin(path);
  const reason = await financialReason(form, actor.email);
  const booking = String(form.get("booking")),
    date = String(form.get("date")),
    revision = form.get("revision") ? Number(form.get("revision")) : null;
  if (
    !uuid.test(booking) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !form.has("verified") ||
    (revision !== null && (!Number.isSafeInteger(revision) || revision <= 0))
  )
    return invalid(actor.email, "booking_check_ins", "Confirm the booking date and evidence.");
  try {
    await adminRest("rpc/confirm_booking_date", {
      method: "POST",
      auditId: booking,
      reason,
      body: JSON.stringify({ p_booking: booking, p_date: date, p_previous: revision }),
    });
  } catch {
    result("Unable to confirm this date. Refresh the booking and check its status and latest date.");
  }
  result("Check-in date confirmed. Review the updated calculation before deciding.", true);
}
