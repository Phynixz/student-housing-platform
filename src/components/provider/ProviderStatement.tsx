import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import SectionCard from "@/components/portal/SectionCard";

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amount / 100);
export default async function ProviderStatement({ propertyId }: { propertyId: string | null }) {
  const { provider } = await requireLandlord();
  const scope =
    "&provider_id=eq." +
    provider.id +
    (propertyId ? "&property_id=eq." + encodeURIComponent(propertyId) : "");
  const [ledger, commissions, reserves] = await Promise.all([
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
    supabaseSecretRest<
      {
        reference: string;
        verified_at: string;
        amount_kobo: number;
        commission_kobo: number;
        service_fee_kobo: number;
        provider_share_kobo: number;
        bearer: string;
      }[]
    >(
      "provider_commission_statement?select=reference,verified_at,amount_kobo,commission_kobo,service_fee_kobo,provider_share_kobo,bearer&order=verified_at.desc" +
        scope,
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
          Maintenance reserve ·{" "}
          {reserves.length
            ? money(reserves.reduce((sum, r) => sum + Number(r.balance_kobo), 0))
            : "No recorded balance"}
        </p>
        <h3 className="font-bold">Payout and reserve ledger</h3>
        {!ledger.length && <p>No settlement or reserve entries recorded.</p>}
        {ledger.map((r) => (
          <p key={r.id}>
            {r.occurred_on} · {r.properties.name} · {r.kind.replaceAll("_", " ")} · {money(r.amount_kobo)} ·{" "}
            {r.evidence_reference}
          </p>
        ))}
        <h3 className="font-bold">Commission breakdown</h3>
        {!commissions.length && <p>No verified split payments.</p>}
        {commissions.map((c) => (
          <div key={c.reference} className="break-words border-t pt-2">
            <p>
              {c.verified_at.slice(0, 10)} · {c.reference}
            </p>
            <p>
              Collected {money(c.amount_kobo)} · Commission {money(c.commission_kobo)} · Student fee{" "}
              {money(c.service_fee_kobo)} · Your share before processing fees {money(c.provider_share_kobo)} ·
              Fees paid by {c.bearer === "account" ? "main account" : "provider"}
            </p>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
