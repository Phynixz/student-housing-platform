import Link from "next/link";
import { money, summary, type Selection } from "@/lib/data/finance-reports";

export default async function FinancialOverview({
  filters,
  compact = false,
}: {
  filters: Selection;
  compact?: boolean;
}) {
  const totals = await summary(filters).catch((error) => {
    console.error("Financial summary unavailable", error);
    return null;
  });
  if (!totals) return <p role="status">Financial totals unavailable. Check the reporting migration.</p>;
  const figures = [
    ["Verified payments", money(totals.paid)],
    ["De Crown Service Fees", money(totals.service)],
    ["Recorded Paystack charges", money(totals.charges)],
    ["Expected agency net", totals.missing_net ? "Incomplete" : money(totals.net)],
    ["Landlord receipts", money(totals.landlord_received)],
    ["Approved refunds · unsent", money(totals.approved)],
    ["Settlement exceptions", totals.exceptions],
    ["Open disputes", totals.disputes],
    ...(compact
      ? []
      : [
          ["Checkout attempts", totals.attempts],
          ["Verified, excluding reversals", totals.verified],
          ["Reversed payments", totals.reversed],
          ["Accommodation rent", money(totals.rent)],
          ["Legacy commissions", money(totals.legacy)],
          ["Expected landlord share", money(totals.landlord_due)],
          ["Agency receipts", money(totals.agency_received)],
          ["Missing Paystack charges", totals.missing_fees],
        ]),
  ];
  return (
    <section className="admin-section" aria-label="Financial overview">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2>{filters.mode === "test" ? "Test payments · simulated amounts" : "Live payment history"}</h2>
        {compact && (
          <Link className="admin-row-action" href={"/admin/payments/reports?" + new URLSearchParams(filters)}>
            Reports and CSV exports →
          </Link>
        )}
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 p-4">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="mt-2 text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-600">
        Totals use checkout creation dates. Earnings exclude reversals. Unsent refunds are shown separately.{" "}
        {Boolean(totals.missing_fees) && "Some processing charges are still unknown."}
      </p>
    </section>
  );
}
