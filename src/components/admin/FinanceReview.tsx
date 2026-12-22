import FinanceSettings from "./FinanceSettings";
import CancellationCases from "./CancellationCases";
import { recordProviderEntry, reviewFinance } from "@/app/admin/payments/finance-actions";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import type { PaymentProviderSetup } from "@/lib/data/admin-payments";
import AdminRecordTable from "./AdminRecordTable";
const field = "block mt-1 w-full rounded border bg-white p-2";
type Case = {
  id: string;
  kind: string;
  booking_id: string;
  reason: string;
  status: string;
  event_key: string | null;
  feedback: string | null;
  created_at: string;
  room_reservations: { properties: { name: string } };
};
export default async function FinanceReview({
  view,
  providers,
  propertyId,
}: {
  view: string;
  providers: PaymentProviderSetup[];
  propertyId?: string;
}) {
  const actor = await requireAdmin("/admin/payments");
  if(view === "settings") return <section className="admin-section" id="financial-review"><FinanceSettings owner={actor.role==="owner"}/></section>;
  if(view === "cancellations") return <section className="admin-section" id="financial-review">
    <h2>Cancellations & refunds</h2>
    <CancellationCases owner={actor.role === "owner"} propertyId={propertyId}/>
  </section>;
  const [properties, entries, cases] = await Promise.all([
    view !== "settlements" ? [] : adminRest<{ id: string; provider_id: string; name: string }[]>(
      "properties?select=id,provider_id,name&order=name" + (propertyId ? "&id=eq." + propertyId : ""),
    ),
    view !== "settlements" ? [] : adminRest<
      {
        id: string;
        kind: string;
        amount_kobo: number;
        occurred_on: string;
        evidence_reference: string;
        properties: { name: string };
      }[]
    >(
      "provider_ledger?select=id,kind,amount_kobo,occurred_on,evidence_reference,properties(name)&order=created_at.desc&limit=50" +
        (propertyId ? "&property_id=eq." + propertyId : ""),
    ),
    view !== "disputes" ? [] : adminRest<Case[]>(
      "financial_cases?kind=neq.cancellation&select=id,booking_id,kind,status,reason,event_key,feedback,created_at,room_reservations!inner(properties(name))&order=created_at.desc" +
        (propertyId ? "&room_reservations.property_id=eq." + propertyId : ""),
    ),
  ]);
  return (
    <section className="admin-section" id="financial-review">
      {view === "disputes" ? <>
      <h2>Disputes, reversals and legacy requests</h2>
      <p className="admin-section-description">Closing a dispute leaves the booking and payment unchanged.</p>
      <AdminRecordTable
        label="Financial cases"
        columns={["Property", "Case", "Received", "Status"]}
        searchLabel="Search property, booking or case"
        empty="No financial cases."
        filters={["open", "reviewing", "closed"].map((value) => ({ value, label: value }))}
        records={cases.map((c) => ({
          id: c.id,
          title: c.kind + " / " + c.room_reservations.properties.name,
          status: c.status,
          searchable: [c.booking_id, c.kind, c.reason, c.room_reservations.properties.name].join(" "),
          cells: [c.room_reservations.properties.name, c.kind, c.created_at.slice(0, 10), c.status],
          detail: (
            <div className="grid gap-3 text-sm">
              <p>Booking {c.booking_id}</p>
              <p>{c.reason}</p>
              {c.feedback && <p>{c.feedback}</p>}
              {c.status !== "closed" && c.kind !== "refund" && (
                <form action={reviewFinance} className="grid gap-3">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="previous" value={c.status} />
                  <label>
                    {c.event_key ? "Internal reconciliation note" : "Response to student"}
                    <textarea required name="feedback" minLength={5} maxLength={1000} className={field} />
                  </label>
                  <div className="flex gap-2">
                    {c.status === "open" && (
                      <button className="admin-row-action" name="status" value="reviewing">
                        Start review
                      </button>
                    )}
                    <button className="admin-row-action" name="status" value="closed">
                      Close review
                    </button>
                  </div>
                </form>
              )}
            </div>
          ),
        }))}
      />
      </> : <>
      <h2>External settlements</h2>
      <details className="mt-5">
        <summary className="cursor-pointer font-semibold">Record an external settlement</summary>
        <p className="my-3 text-sm">
          Use a confirmed external statement. Entries appear on the landlord’s report. This action does not
          move money.
        </p>
        <form action={recordProviderEntry} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <label>
            Property and provider
            <select className={field} name="target" required>
              <option value="">Select property</option>
              {properties.map((property) => {
                const provider = providers.find((p) => p.id === property.provider_id);
                return (
                  provider && (
                    <option key={property.id} value={provider.id + "/" + property.id}>
                      {property.name} / {provider.display_name}
                    </option>
                  )
                );
              })}
            </select>
          </label>
          <input type="hidden" name="kind" value="settlement" />
          <label>
            Amount (NGN)
            <input className={field} name="amount" type="number" step="0.01" min="0.01" required />
          </label>
          <label>
            Statement reference
            <input className={field} required name="reference" minLength={4} maxLength={120} />
          </label>
          <label>
            Posting date
            <input className={field} required name="date" type="date" />
          </label>
          <label>
            Reason for entry
            <textarea name="reason" minLength={5} maxLength={500} required className={field} />
          </label>
          <label className="self-center">
            <input type="checkbox" required name="verified" /> I verified the statement and recipient.
          </label>
          <button className="admin-row-action justify-self-start">Record entry</button>
        </form>
        {entries.length > 0 && <h3 className="mt-4 font-semibold">Latest entries</h3>}
        {entries.map((e) => (
          <p className="mt-2 text-sm" key={e.id}>
            {e.occurred_on} · {e.properties.name} · {e.kind.replaceAll("_", " ")} · NGN{" "}
            {(e.amount_kobo / 100).toFixed(2)} · {e.evidence_reference}
          </p>
        ))}
      </details></>}
    </section>
  );
}
