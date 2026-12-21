import { landlordRows, money } from "@/lib/data/finance-reports";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import SectionCard from "@/components/portal/SectionCard";

export default async function ProviderStatement({ propertyId }: { propertyId: string | null }) {
  const { provider } = await requireLandlord();
  const scope =
    "&provider_id=eq." +
    provider.id +
    (propertyId ? "&property_id=eq." + encodeURIComponent(propertyId) : "");
  const filters = { property_id: propertyId ?? undefined };
  const [ledger, live, test, terms, reserves] = await Promise.all([
    supabaseSecretRest<
      {
        id: string;
        kind: string;
        amount_kobo: number;
        evidence_reference: string;
        occurred_on: string;
        properties: { name: string };
      }[]
    >(
      "provider_ledger?select=id,properties(name),kind,amount_kobo,evidence_reference,occurred_on&order=occurred_on.desc" +
        scope,
    ),
    landlordRows({ ...filters, mode: "live" }),
    landlordRows({ ...filters, mode: "test" }),
    supabaseSecretRest<{ rate_bps: number; terms: string }[]>(
      "reserve_terms?select=rate_bps,terms&order=revision.desc&limit=1",
    ),
    supabaseSecretRest<{ balance_kobo: number }[]>("provider_reserves?select=balance_kobo" + scope),
  ]);
  return (
    <SectionCard
      title="Settlement statement"
      description="Verified collections and recorded payouts are listed separately."
    >
      <div className="grid gap-4 text-sm">
        <p>
          <strong className="block">Optional maintenance reserve · Coming Soon</strong>
          {terms[0] && (
            <span className="block">
              Proposed rate {terms[0].rate_bps / 100}% · {terms[0].terms}
            </span>
          )}
          No deductions or transfers are active. Historical balance ·{" "}
          {reserves.length
            ? money(reserves.reduce((sum, r) => sum + Number(r.balance_kobo), 0))
            : "No recorded balance"}
        </p>
        <h3 className="font-bold">Payout and reserve ledger</h3>
        {!ledger.length && <p>No settlement or reserve entries recorded.</p>}
        {ledger.map((r) => (
          <p id={"settlement-"+r.id} key={r.id}>
            {r.occurred_on} · {r.properties.name} · {r.kind.replaceAll("_", " ")} · {money(r.amount_kobo)} ·{" "}
            {r.evidence_reference}
          </p>
        ))}
        <h3 className="font-bold">Commission and settlements</h3>
        <p>
          For new bookings you receive all annual rent and required property charges. Students pay the De
          Crown Service Fee separately. De Crown covers Paystack charges.
        </p>
        {[live, test].map((rows, index) => {
          const mode = index ? "test" : "live";
          return (
            <details key={mode} open={!index}>
              <summary className="font-semibold cursor-pointer">
                {index ? "Test payments · simulations only" : "Live payments"} · Latest 50
              </summary>
              <a
                className="my-3 inline-block underline"
                href={
                  "/provider/reports/settlements?" +
                  new URLSearchParams({ mode, ...(propertyId ? { property_id: propertyId } : {}) })
                }
              >
                Download full {mode} statement (CSV)
              </a>
              {!rows.length && <p>No verified payments.</p>}
              {rows.map((r) => (
                <div id={"settlement-"+r.booking_id} key={String(r.reference)} className="break-words border-t py-3">
                  <p className="font-semibold">
                    {String(r.verified_at).slice(0, 10)} · {r.property_name} · {r.reference}{" "}
                    {r.reversed ? "· Reversed" : ""}
                  </p>
                  <p>
                    Rent {money(r.rent_kobo)} · Required charges {money(r.property_fees_kobo)} · De Crown
                    Service Fee {money(r.service_fee_kobo)}{" "}
                    {r.commission_bps != null && "(" + Number(r.commission_bps) / 100 + "%)"} · Student paid{" "}
                    {money(r.paid_kobo)}
                  </p>
                  {Boolean(r.legacy_commission_kobo) && (
                    <p>Historical commission {money(r.legacy_commission_kobo)}</p>
                  )}
                  <p>
                    Your share {money(r.landlord_due_kobo)} · Settlement{" "}
                    {r.landlord_received_kobo == null ? "pending" : money(r.landlord_received_kobo)} ·
                    Difference {money(r.landlord_variance_kobo)} {r.landlord_statement}
                  </p>
                  {Boolean(r.landlord_refund_kobo) && (
                    <p>
                      Refund under agency management · Your provisional share {money(r.landlord_refund_kobo)}{" "}
                      · No money transferred
                    </p>
                  )}
                </div>
              ))}
            </details>
          );
        })}
      </div>
    </SectionCard>
  );
}
