import Link from "next/link";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import { paymentDeliveries, ledgerRows, type Filters, type Transaction } from "@/lib/data/financial-ledger";
import { reconcile } from "./actions";

const path = "/admin/payments/ledger";
const field = "mt-1 block w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm";
const money = (n: string | null) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-NG", { currency: "NGN", style: "currency" }).format(Number(n) / 100);
type Props = { searchParams: Promise<Filters> };
function Details({ row: r }: { row: Transaction }) {
  const settlement =
    (r.mode === "live"||r.mode==="test") &&
    r.current_status === "expected" &&
    ["agency_split", "landlord_split"].includes(r.kind);
  const inactive = r.kind.startsWith("refund") || r.status === "refunded" || r.kind.startsWith("reserve");
  return (
    <div className="grid gap-5 text-sm lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className="font-bold">Payment evidence</h3>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 break-words">
          {Object.entries({
            Transaction: r.id,
            Reference: r.reference,
            "Current status": r.current_status,
            Booking: r.booking_id,
            Student: r.student_id,
            Property: r.property_name,
            "Property ID": r.property_id,
            Landlord: r.provider_name,
            "Provider ID": r.provider_id,
            Method: [r.processor, r.payment_method, r.mode].filter(Boolean).join(" · "),
            Evidence: r.evidence,
            Reason: r.reason,
            Created: r.created_at,
            Updated: r.updated_at,
          }).map(([label, value]) => (
            <div className="contents" key={label}>
              <dt className="text-[var(--muted)]">{label}</dt>
              <dd className="min-w-0">{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-3">
          {r.reference && (
            <Link className="underline" href={path + "?reference=" + encodeURIComponent(r.reference)}>
              Payment and related entries
            </Link>
          )}
          {r.related_id && (
            <Link className="underline" href={path + "?id=" + r.related_id}>
              Original entry
            </Link>
          )}
        </div>
      </div>
      {inactive ? (
        <p>Read-only history</p>
      ) : (
        <form action={reconcile} className="grid content-start gap-3 rounded-xl border p-4">
          <h3 className="font-bold">Settlement reconciliation</h3>
          <p>
            Use independent statement evidence. A verified payment alone does not confirm a payout. Entries
            are permanent and do not move money.
          </p>
          <input type="hidden" name="id" value={r.id} />
          <label>
            Outcome
            <select name="kind" className={field}>
              <option value="review">Record investigation</option>
              {settlement && <option value="settlement">Record {r.mode==="test"?"test":"confirmed"} {r.recipient} settlement</option>}
              {r.actual_kobo != null && <option value="adjustment">Append a signed adjustment</option>}
            </select>
          </label>
          {(settlement || r.actual_kobo != null) && (
            <label>
              Whole kobo for settlement or adjustment
              <input name="amount" type="number" step="1" className={field} />
            </label>
          )}
          <label>
            Unique statement or case reference
            <input required minLength={4} maxLength={120} name="evidence" className={field} />
          </label>
          <label>
            Explanation
            <textarea name="reason" minLength={5} maxLength={500} required className={field} />
          </label>
          <label>
            <input type="checkbox" name="checked" required /> I checked the payment, recipient and evidence.
          </label>
          <button className="admin-row-action justify-self-start">Record outcome</button>
        </form>
      )}
    </div>
  );
}
async function Ledger({ searchParams }: Props) {
  const filters = await searchParams;
  const page = Math.max(1, Math.min(Number.parseInt(filters.page ?? "1", 10) || 1, 1000000));
  const rows = await ledgerRows(filters, (page - 1) * 50);
  const deliveries = filters.reference ? await paymentDeliveries(filters.reference) : [];
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters))
    if (v && !["message", "error", "page"].includes(k)) params.set(k, v);
  const link = (n: number) => path + "?" + params + "&page=" + n;
  return (
    <div className="admin-page">
      <AdminPageHeading title="Financial transactions and ledger">
        Amounts are in naira. A dash means the amount is unknown or does not apply. Split instructions and
        actual settlements are recorded separately.
      </AdminPageHeading>
      <AdminActionFeedback message={filters.message} error={filters.error} />
      <section className="admin-section">
        <div className="mb-4 flex flex-wrap justify-between gap-2">
          <Link className="underline" href="/admin/payments">
            Payments and configuration
          </Link>
          <a href={path + "/export?" + params} className="admin-row-action">
            Export filtered CSV (kobo)
          </a>
        </div>
        <form className="grid gap-3 text-sm md:grid-cols-3 xl:grid-cols-5" method="get">
          {Object.entries({
            q: "Search name, reference or ID",
            from: "From (Lagos)",
            to: "Through (Lagos)",
            kind: "Transaction type",
            status: "Status",
            property_id: "Property ID",
            provider_id: "Landlord ID",
            booking_id: "Booking ID",
            reference: "Payment reference",
            mode: "Mode",
          }).map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                className={field}
                type={["from", "to"].includes(name) ? "date" : "search"}
                name={name}
                defaultValue={filters[name]}
                placeholder={
                  name === "kind" ? "e.g. landlord_split" : name === "status" ? "e.g. difference" : undefined
                }
              />
            </label>
          ))}
          <div className="flex items-center gap-3">
            <button className="admin-row-action">Filter</button>
            <Link href={path} className="underline">
              Reset
            </Link>
          </div>
        </form>
        <nav className="my-4 flex flex-wrap gap-4 text-sm">
          {["pending", "failed", "expected", "difference", "disputed"].map((s) => (
            <Link className="capitalize underline" key={s} href={path + "?status=" + s}>
              {s}
            </Link>
          ))}
        </nav>
        {filters.reference && (
          <details className="my-4 rounded-lg border p-4 text-sm">
            <summary className="cursor-pointer font-semibold">
              Verified webhook deliveries for this reference (latest 50)
            </summary>
            <p className="my-3">
              A valid signature confirms the source of an event. Settlement still requires independent
              evidence.
            </p>
            {!deliveries.length && <p>No matching deliveries recorded.</p>}
            {deliveries.map((d) => (
              <div className="mt-2 border-t py-2" key={d.id}>
                <p>
                  {d.received_at} · {d.mode} · {d.event} · {d.external_id ?? "No event ID"}
                </p>
                {d.amount_kobo != null && (
                  <p>
                    {d.currency} {(d.amount_kobo / 100).toFixed(2)}
                  </p>
                )}
                <p className="break-all text-xs">SHA-256 {d.digest}</p>
              </div>
            ))}
          </details>
        )}
        <AdminRecordTable
          label="Ledger"
          key={params.toString() + page}
          columns={[
            "Date (Lagos)",
            "Type / recipient",
            "Reference",
            "Status",
            "Expected",
            "Actual",
            "Difference",
          ]}
          empty="No matching transactions."
          records={rows.slice(0, 50).map((r) => ({
            id: r.id,
            title: r.kind.replaceAll("_", " "),
            cells: [
              new Date(r.created_at).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" }),
              r.kind.replaceAll("_", " ") + " · " + r.recipient,
              r.reference ?? r.evidence ?? r.id,
              r.status === r.current_status ? r.status : r.status + " → " + r.current_status,
              money(r.expected_kobo),
              money(r.actual_kobo),
              money(r.difference_kobo),
            ],
            detail: <Details row={r} />,
          }))}
        />
        <nav className="mt-4 flex gap-4 text-sm">
          {page > 1 && <Link href={link(page - 1)}>Previous</Link>} Page {page}{" "}
          {rows.length > 50 && <Link href={link(page + 1)}>Next</Link>}
        </nav>
      </section>
    </div>
  );
}
export default function Page(props: Props) {
  return (
    <AdminWorkspaceNav current="payments">
      <Ledger {...props} />
    </AdminWorkspaceNav>
  );
}
