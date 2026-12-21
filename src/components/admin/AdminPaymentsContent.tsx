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
  const [setup, roomPayments] = await Promise.all([
    getPaymentProviderSetups().catch(() => null),
    getAdminRoomPayments(propertyId),
  ]);
  const providers = setup ?? [];
  const activeCount = providers.filter((provider) => provider.paymentAccount?.status === "active" && provider.paymentAccount.checkout_mode==="test").length;
  const pendingCount = providers.filter((provider) => provider.paymentAccount?.status === "pending").length;
  const setupNeededCount = providers.filter((provider) => !provider.paymentAccount).length;

  return (
    <div className="admin-page">
      <AdminPageHeading
        title="Payments & allocations"
        shortcuts={[
          { href: "#holds", label: "Reservations and holds" },
          { href: "#room-payments", label: "Room payment attempts" },
          { href: "#financial-review", label: "Financial review" },
          { href: "#payout-setup", label: "Provider payout setup" },
        ]}
      >
        Reconcile room payment exceptions and manage provider payout accounts.
      </AdminPageHeading>

      <Link
        className="admin-row-action my-4"
        href={"/admin/payments/ledger" + (propertyId ? "?property_id=" + propertyId : "")}
      >
        Financial transactions and ledger →
      </Link>
      <AdminActionFeedback message={params.message} error={params.error} />
      <AdminPropertyScope id={propertyId} label="Payment attempts" reset="/admin/payments#room-payments" />
      <FinancialOverview compact filters={{mode:"test",report:"transactions",...(propertyId?{property_id:propertyId}:{})}}/>
      <AdminRoomPayments result={roomPayments} />
      <ReservationQueue propertyId={propertyId} />
      <FinanceReview providers={providers} propertyId={propertyId} />

      {setup === null ? (
        <p id="payout-setup" role="status" className="mt-6">
          Provider payout setup is unavailable.
        </p>
      ) : (
        <section id="payout-setup" aria-labelledby="payout-heading" className="mt-10">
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
      )}
    </div>
  );
}
