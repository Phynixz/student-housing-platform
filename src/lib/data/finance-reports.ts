import "server-only";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { dateFilters, uuid, type Filters } from "@/lib/data/financial-ledger";

const base = ["created_at", "reference", "property_name", "mode"];
const payment = [...base, "payment_status", "paid_kobo"];
const statement = [
  ...base,
  "booking_id",
  "verified_at",
  "rent_kobo",
  "property_fees_kobo",
  "commission_bps",
  "service_fee_kobo",
  "legacy_commission_kobo",
  "paid_kobo",
  "fee_bearer",
  "landlord_due_kobo",
  "landlord_received_kobo",
  "landlord_variance_kobo",
  "landlord_recorded_at",
  "landlord_statement",
  "reversed",
  "landlord_refund_kobo",
];
const cases = [...base, "id", "booking_id", "kind", "status", "paid_kobo"];
export const reports = {
  transactions: [
    ...payment,
    "booking_id",
    "provider_name",
    "student_total_kobo",
    "verified_at",
    "paid_at",
    "split_instructed",
    "reconciliation_status",
    "open_disputes",
    "approved_refund_kobo",
  ],
  commission: [
    ...payment,
    "rent_kobo",
    "band_revision",
    "commission_bps",
    "service_fee_kobo",
    "legacy_commission_kobo",
    "processing_fee_kobo",
    "net_agency_kobo",
    "agency_received_kobo",
    "reversed",
  ],
  charges: [...payment, "processing_fee_kobo", "fee_bearer", "net_agency_kobo", "reversed"],
  settlements: [...statement, "provider_name"],
  reconciliation: [
    ...payment,
    "reconciliation_status",
    "landlord_due_kobo",
    "landlord_received_kobo",
    "landlord_variance_kobo",
    "agency_received_kobo",
    "net_agency_kobo",
    "agency_variance_kobo",
    "agency_statement",
    "landlord_statement",
    "agency_recorded_at",
    "landlord_recorded_at",
    "open_disputes",
  ],
  refunds: [
    ...cases,
    "cancellation_cause",
    "decision",
    "cause",
    "check_in",
    "rule",
    "rate_bps",
    "refund_status",
    "refund_kobo",
    "landlord_kobo",
    "agency_kobo",
    "landlord_received_kobo",
    "agency_received_kobo",
    "reconciliation_status",
    "staff_id",
    "decided_at",
  ],
  disputes: [
    ...cases,
    "event_key",
    "landlord_received_kobo",
    "agency_received_kobo",
    "reconciliation_status",
  ],
};
export type Selection = {
  report: keyof typeof reports;
  mode: "test" | "live" | "unpaid";
  from?: string;
  to?: string;
  property_id?: string;
};
export type Row = Record<string, number | string | boolean | null>;
export const money = (n: unknown) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(n) / 100);
export function selection(filters: Filters): Selection {
  const { report = "transactions", mode = "test", from, to, property_id } = filters;
  if (
    !Object.hasOwn(reports, report) ||
    !(mode === "live" || mode === "test" || (mode === "unpaid" && report === "refunds")) ||
    (property_id && !uuid.test(property_id))
  )
    throw Error("Invalid scope");
  for (const d of [from, to])
    if (
      d &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        !Number.isFinite(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d)
    )
      throw Error("Invalid date");
  if (from && to && from > to) throw Error("Check date range");
  return {
    report: report as keyof typeof reports,
    mode,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(property_id ? { property_id } : {}),
  };
}
export function query(s: Selection, offset: number, limit: number, provider?: string) {
  const isCase = s.report === "refunds" || s.report === "disputes";
  const params = new URLSearchParams({
    select: (provider ? statement : reports[s.report]).join(","),
    order: "created_at.desc," + (isCase ? "id" : "reference") + ".desc",
    mode: "eq." + s.mode,
    limit: String(limit),
    offset: String(offset),
  });
  if (s.property_id) params.set("property_id", "eq." + s.property_id);
  if (provider) params.set("provider_id", "eq." + provider);
  if (isCase)
    params.set("kind", s.report === "refunds" ? "in.(cancellation,refund)" : "in.(chargeback,reversal)");
  if (["settlements", "charges", "commission"].includes(s.report)) params.set("paid_kobo", "not.is.null");
  dateFilters(params, s);
  return (isCase ? "finance_case_report?" : "payment_statement?") + params;
}
export async function reportRows(s: Selection, offset = 0, limit = 51) {
  await requireAdmin("/admin/payments");
  return adminRest<Row[]>(query(s, offset, limit));
}
export async function summary(s: Selection) {
  await requireAdmin("/admin/payments");
  const dates = new URLSearchParams();
  dateFilters(dates, s);
  const range = dates.getAll("created_at");
  return adminRest<Record<string, number | null>>("rpc/financial_summary", {
    method: "POST",
    body: JSON.stringify({
      p_property: s.property_id ?? null,
      p_mode: s.mode,
      p_from: range.find((x) => x.startsWith("gte."))?.slice(4) ?? null,
      p_to: range.find((x) => x.startsWith("lt."))?.slice(3) ?? null,
    }),
  });
}
export async function landlordRows(filters: Filters, all = false) {
  const { provider } = await requireLandlord();
  if (!provider?.id) throw Error("Missing provider");
  const s = selection({ ...filters, report: "settlements" });
  const rows: Row[] = [];
  for (;;) {
    const page = await supabaseSecretRest<Row[]>(query(s, rows.length, all ? 250 : 50, provider.id));
    rows.push(...page);
    if (!all || page.length < 250) return rows;
  }
}
export function download(rows: Row[], report: keyof typeof reports, landlord = false) {
  const cols = landlord ? statement : reports[report];
  const cell = (v: Row[string]) => {
    const raw = String(v ?? "");
    return (
      '"' + (typeof v === "string" && /^\s*[-=+@]/.test(raw) ? "'" : "") + raw.replaceAll('"', '""') + '"'
    );
  };
  return new Response(
    [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n"),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="' + report + '.csv"',
        "Cache-Control": "private, no-store",
      },
    },
  );
}
