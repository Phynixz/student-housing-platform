import Link from "next/link";
import FinancialOverview from "./FinancialOverview";
import FinanceReview from "./FinanceReview";
import ReservationQueue from "./ReservationQueue";
import AdminPropertyScope, { propertyScope } from "./AdminPropertyScope";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import { requireAdmin } from "@/lib/data/admin";
import AdminPaymentsList from "@/components/admin/AdminPaymentsList";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminRoomPayments from "@/components/admin/AdminRoomPayments";
import { getAdminRoomPayments } from "@/lib/data/admin-room-payments";
import { getPaymentProviderSetups } from "@/lib/data/admin-payments";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminPaymentsContentProps {
  searchParams: Promise<{
    view?: string;
    "table.cancellation-requests.record"?:string;
    "table.financial-cases.record"?:string;
    "table.reservations.record"?:string;
    propertyId?: string;
    message?: string;
    error?: string;
  }>;
}

export default async function AdminPaymentsContent({ searchParams }: AdminPaymentsContentProps) {
  await requireAdmin("/admin/payments");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Payout setup" />;
  }

  const params = await searchParams;
  const propertyId = propertyScope(params.propertyId);
  const tabs = [
    ["payments","Attempts"], ["holds","Reservations"], ["cancellations","Cancellations & refunds"],
    ["disputes","Disputes"], ["settlements","Settlements"], ["payouts","Payout setup"], ["settings","Fee settings"],
  ];
  const view = params["table.cancellation-requests.record"] ? "cancellations" :
    params["table.financial-cases.record"] ? "disputes" : params["table.reservations.record"] ? "holds" :
    tabs.find(([key])=>key===params.view)?.[0] ?? "payments";
  const setup = ["payouts","settlements"].includes(view) ? await getPaymentProviderSetups().catch(()=>null) : [];
  const providers = setup ?? [];
  const activeCount = providers.filter(p=>p.paymentAccount?.status==="active" && p.paymentAccount.checkout_mode==="test").length;
  const pendingCount = providers.filter(p=>p.paymentAccount?.status==="pending" || (p.paymentAccount?.status==="active" && p.paymentAccount.checkout_mode!=="test")).length;
  const setupNeededCount = providers.filter(p=>!p.paymentAccount).length;
  return (
    <div className="admin-page">
      <AdminPageHeading title="Payments">
        Review checkouts, manage cancellations and reconcile landlord settlements.
      </AdminPageHeading>
      <nav className="admin-review-queues" aria-label="Payment sections">
        {tabs.map(([key,label])=><Link key={key} aria-current={view===key?"page":undefined}
          href={"/admin/payments?view="+key+(propertyId && !["payouts","settings"].includes(key)?"&propertyId="+propertyId:"")}>{label}</Link>)}
        <Link href={"/admin/payments/ledger"+(propertyId?"?property_id="+propertyId:"")}>Ledger →</Link>
      </nav>
      <AdminActionFeedback message={params.message} error={params.error} />
      <AdminPropertyScope id={propertyId} label="Payments" reset={"/admin/payments?view="+view} />
      {view==="payments" && <>
        <FinancialOverview compact filters={{mode:"test",report:"transactions",...(propertyId?{property_id:propertyId}:{})}}/>
        <AdminRoomPayments result={await getAdminRoomPayments(propertyId)} />
      </>}
      {view==="holds" && <ReservationQueue propertyId={propertyId} />}
      {["disputes","cancellations","settings","settlements"].includes(view) && <FinanceReview view={view} providers={providers} propertyId={propertyId} />}
      {view==="payouts" && (setup === null ? (
        <p id="payout-setup" role="status" className="mt-6">
          Provider payout setup is unavailable.
        </p>
      ) : (
        <section id="payout-setup" aria-labelledby="payout-heading" className="mt-6">
          <h2 id="payout-heading" className="text-xl font-bold">
            Provider payout setup
          </h2>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            <p className="font-bold">Paystack test mode only</p>
            <p className="mt-1">
              Create and verify the provider&apos;s test subaccount in Paystack, re-save any older setup for test checkout, confirm the settlement
              bank/account is correct, then paste only the resulting <strong>ACCT_…</strong> code here. Do not
              paste Paystack secret keys into this form.
            </p>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "Payout-ready",
                value: activeCount,
                detail: "Active subaccounts",
                color: "text-emerald-800",
              },
              {
                label: "Awaiting activation",
                value: pendingCount,
                detail: "Pending setup",
                color: "text-amber-900",
              },
              {
                label: "Setup needed",
                value: setupNeededCount,
                detail: "No subaccount yet",
                color: "text-[var(--forest)]",
              },
            ].map((stat) => (
              <div key={stat.label} className="admin-card px-5 py-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">{stat.label}</p>
                <p className={`mt-2 text-3xl font-bold tabular-nums ${stat.color}`}>{stat.value}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">{stat.detail}</p>
              </div>
            ))}
          </div>

          <AdminPaymentsList providers={providers} />
        </section>
      ))}
    </div>
  );
}
