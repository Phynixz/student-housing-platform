import { recordProviderEntry, draftTerms, reviewFinance } from "@/app/admin/payments/finance-actions";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import type { PaymentProviderSetup } from "@/lib/data/admin-payments";
import AdminRecordTable from "./AdminRecordTable";
const field = "block mt-1 w-full rounded border bg-white p-2";
type Terms = {
  id: string;
  providers: { display_name: string };
  commission_bps: number;
  band_min_kobo: number | null;
  band_max_kobo: number | null;
  commission_base: string;
  service_fee_kobo: number;
  bearer: string;
};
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
  providers,
  propertyId,
}: {
  providers: PaymentProviderSetup[];
  propertyId?: string;
}) {
  const actor = await requireAdmin("/admin/payments");
  const [properties, entries, terms, cases] = await Promise.all([
    adminRest<{ id: string; provider_id: string; name: string }[]>(
      "properties?select=id,provider_id,name&order=name" + (propertyId ? "&id=eq." + propertyId : ""),
    ),
    adminRest<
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
    adminRest<Terms[]>(
      "agency_payment_terms?select=id,providers(display_name),commission_bps,band_min_kobo,band_max_kobo,commission_base,service_fee_kobo,bearer&order=created_at.desc&limit=50",
    ),
    adminRest<Case[]>(
      "financial_cases?select=id,booking_id,kind,status,reason,event_key,feedback,created_at,room_reservations!inner(properties(name))&order=created_at.desc" +
        (propertyId ? "&room_reservations.property_id=eq." + propertyId : ""),
    ),
  ]);
  return (
    <section className="admin-section" id="financial-review">
      <h2>Refund and dispute management</h2>
      <button disabled className="my-2 rounded border px-3 py-2 text-sm opacity-60">
        Refunds unavailable
      </button>
      <p className="admin-section-description">
        Review requests and payment events here. Closing a case leaves the booking, allocation and payment
        unchanged.
      </p>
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
      <details className="mt-5">
        <summary className="cursor-pointer font-semibold">
          Financial configuration · Agency commission and student fees
        </summary>
        <p className="my-3 text-sm">
          Draft terms only. Activation requires separate approval. Existing quotes stay unchanged.
        </p>
        {actor.role !== "owner" ? (
          <p>Only owners can draft terms.</p>
        ) : providers.length ? (
          <form action={draftTerms} className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <label>
              Verified provider
              <select required name="provider" className={field}>
                <option value="">Select provider</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name ?? p.id}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Commission (%)
              <input
                name="commission"
                type="number"
                min="0"
                max="100"
                step="0.01"
                required
                className={field}
              />
            </label>
            <label>
              Commission applies to
              <select name="base" required className={field}>
                <option value="">Select base</option>
                <option value="rent">Rent only</option>
                <option value="subtotal">Rent and required property fees</option>
              </select>
            </label>
            <label>
              Student service fee (NGN)
              <input type="number" name="fee" required step="0.01" min="0" className={field} />
            </label>
            <label>
              Paystack charges paid by
              <input type="hidden" name="bearer" value="account" />
              <strong className="block">De Crown</strong>
            </label>
            <label>
              Reason for these terms
              <textarea name="reason" minLength={5} maxLength={500} required className={field} />
            </label>
            <label>
              Band minimum (NGN, optional)
              <input className={field} type="number" name="bandMin" step="0.01" min="0" />
            </label>
            <label>
              Band maximum (NGN, optional)
              <input className={field} type="number" name="bandMax" step="0.01" min="0" />
            </label>
            <button className="admin-row-action self-end justify-self-start">Save draft</button>
          </form>
        ) : (
          <p>No verified providers available.</p>
        )}
        {terms.length > 0 && <h3 className="mt-5 font-semibold">Latest drafts</h3>}
        {terms.map((t) => (
          <p className="mt-2 text-sm" key={t.id}>
            {t.providers.display_name}{" "}
            {t.band_min_kobo !== null &&
              t.band_max_kobo !== null &&
              " · NGN " + t.band_min_kobo / 100 + " to " + t.band_max_kobo / 100}{" "}
            · {t.commission_bps / 100}% of {t.commission_base} · NGN {(t.service_fee_kobo / 100).toFixed(2)}{" "}
            student fee · Paystack fees paid by {t.bearer === "account" ? "main account" : "subaccount"}
          </p>
        ))}
      </details>
      <details className="mt-5">
        <summary className="cursor-pointer font-semibold">Record a settlement or reserve entry</summary>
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
          <label>
            Entry
            <select name="kind" required className={field}>
              <option value="">Select entry type</option>
              <option value="settlement">Settled payout</option>
              <option value="reserve_credit">Reserve deposit</option>
              <option disabled>Reserve withdrawals unavailable</option>
            </select>
          </label>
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
      </details>
    </section>
  );
}
