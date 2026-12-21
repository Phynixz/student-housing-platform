import "server-only";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";

export type Filters = Record<string, string | undefined>;
export const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const fields = [
  "id",
  "reference",
  "related_id",
  "booking_id",
  "student_id",
  "property_id",
  "property_name",
  "provider_id",
  "provider_name",
  "kind",
  "recipient",
  "status",
  "current_status",
  "expected_kobo",
  "actual_kobo",
  "difference_kobo",
  "currency",
  "mode",
  "processor",
  "payment_method",
  "evidence",
  "reason",
  "created_at",
  "updated_at",
] as const;
export type Transaction = Record<(typeof fields)[number], string | null> & {
  id: string;
  kind: string;
  status: string;
  created_at: string;
};
export function dateFilters(params: URLSearchParams, filters: Filters) {
  for (const key of ["from", "to"]) {
    const date = filters[key];
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const ms = Date.parse(date + "T00:00:00+01:00");
    if (Number.isFinite(ms))
      params.append(
        "created_at",
        (key === "from" ? "gte." : "lt.") + new Date(ms + (key === "to" ? 86400000 : 0)).toISOString(),
      );
  }
}
export function ledgerQuery(filters: Filters, offset = 0, limit = 51) {
  const params = new URLSearchParams({
    select: fields.join(","),
    order: "created_at.desc,id.desc",
    limit: String(limit),
    offset: String(offset),
  });
  const term = String(filters.q ?? "")
    .trim()
    .slice(0, 100)
    .replace(/[%*\\]/g, " ");
  if (term) params.set("search_text", "ilike.*" + term + "*");
  for (const name of ["property_id", "provider_id", "booking_id", "id"]) {
    const value = filters[name];
    if (value) params.set(name, "eq." + (uuid.test(value) ? value : "00000000-0000-0000-0000-000000000000"));
  }
  for (const name of ["kind", "status", "reference", "mode"]) {
    const value = filters[name];
    if (value) params.set(name === "status" ? "current_status" : name, "eq." + value.slice(0, 200));
  }
  dateFilters(params, filters);
  return "transaction_register?" + params;
}
export async function ledgerRows(filters: Filters, offset = 0, limit = 51) {
  await requireAdmin("/admin/payments/ledger");
  return adminRest<Transaction[]>(ledgerQuery(filters, offset, limit));
}
export function ledgerCsv(rows: Transaction[]) {
  const cell = (v: unknown) => {
    const raw = String(v ?? "");
    const safe = /^\s*[=+@-]/.test(raw) && !/^-[0-9]+$/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [fields.join(","), ...rows.map((r) => fields.map((k) => cell(r[k])).join(","))].join("\r\n");
}

export async function paymentDeliveries(reference: string) {
  await requireAdmin("/admin/payments/ledger");
  const query = new URLSearchParams({
    select: "id,mode,event,external_id,amount_kobo,currency,received_at,digest",
    reference: "eq." + reference.slice(0, 200),
    order: "id.desc",
    limit: "50",
  });
  return adminRest<
    {
      id: number;
      mode: string;
      event: string;
      external_id: string | null;
      amount_kobo: number | null;
      currency: string | null;
      received_at: string;
      digest: string;
    }[]
  >("paystack_event_log?" + query);
}
