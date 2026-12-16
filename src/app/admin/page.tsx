import { getAdminRoomPaymentGroup, getAdminRoomPayments } from "@/lib/data/admin-room-payments";
import { Suspense } from "react";
import Link from "next/link";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import {
  getAdminPropertyReports,
  getAdminSupportRequests,
  getPendingPropertyReviews,
  getPendingProviderVerifications,
  requireAdmin,
} from "@/lib/data/admin";
import { getAdminInventory } from "@/lib/data/admin-inventory";
import { getAdminPropertyDetailSubmissions } from "@/lib/data/property-details";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

async function AdminOverviewContent() {
  await requireAdmin("/admin");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Agency overview" />;
  }

  const [inventory, providers, listings, reports, support, details, roomPayments] =
    await Promise.all([
      getAdminInventory(),
      getPendingProviderVerifications(),
      getPendingPropertyReviews(),
      getAdminPropertyReports(),
      getAdminSupportRequests(),
      getAdminPropertyDetailSubmissions("pending_review", 0),
      getAdminRoomPayments(),
    ]);

  const queues = [
    {
      label: "Room payment exceptions",
      detail: "Checkout attempts that need reconciliation or allocation recovery",
      href: "/admin/payments#room-payments",
      count: roomPayments.status === "available" ? roomPayments.payments.filter((payment) => getAdminRoomPaymentGroup(payment) === "exception").length : null,
    },
    {
      label: "Provider verification",
      detail: "Landlords, agents and property managers",
      href: "/admin/reviews?queue=providers",
      count: providers.length,
    },
    {
      label: "Listing submissions",
      detail: "Listings awaiting a publication decision",
      href: "/admin/reviews?queue=properties",
      count: listings.length,
    },
    {
      label: "Property detail changes",
      detail: "Updated information and photos",
      href: "/admin/reviews?queue=property-details&detailStatus=pending_review",
      count: details.status === "available" ? details.submissions.length : null,
      hasMore: details.status === "available" && details.hasMore,
    },
    {
      label: "Property reports",
      detail: "Open reports and reports under review",
      href: "/admin/operations#reports",
      count: reports.length,
    },
    {
      label: "Support requests",
      detail: "Open requests and requests in progress",
      href: "/admin/operations#support",
      count: support.status === "available" ? support.requests.length : null,
    },
    {
      label: "Room capacity checks",
      detail: "Registered rooms awaiting capacity verification",
      href: "/admin/inventory#capacity-checks",
      count: inventory.rooms.filter((room) => room.capacity_verified_at === null).length,
    },
  ];

  const metrics = [
    {
      label: "Published properties",
      count: inventory.properties.filter((property) => property.publication_status === "published").length,
      href: "/admin/properties",
    },
    {
      label: "Registered physical rooms",
      count: inventory.rooms.length,
      href: "/admin/inventory#rooms",
    },
    {
      label: "Open academic sessions",
      count: inventory.sessions.filter((session) => session.status === "open").length,
      href: "/admin/inventory#sessions",
    },
  ];

  return (
    <div className="admin-dashboard">
      <header className="admin-dashboard-intro">
        <h1>Agency overview</h1>
        <p>See what needs a decision and check the state of student housing inventory.</p>
      </header>
      <div className="admin-dashboard-grid">
        <section className="admin-card" aria-labelledby="admin-queue-heading">
          <div className="admin-card-title">
            <h2 id="admin-queue-heading">Work queues</h2>
          </div>
          <ul className="admin-queue">
            {queues.map(({ href, label, detail, count, hasMore }) => (
              <li key={href}>
                <Link href={href} className="admin-queue-link">
                  <span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </span>
                  <span className="admin-queue-count" data-attention={count !== null && count > 0} data-unavailable={count === null}>
                    {count === null ? "Unavailable" : `${count}${hasMore ? "+" : ""}`}
                  </span>
                  <span aria-hidden="true" className="admin-arrow">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="admin-card admin-ledger" aria-labelledby="admin-inventory-heading">
          <div className="admin-card-title">
            <h2 id="admin-inventory-heading">Housing register</h2>
          </div>
          <dl>
            {metrics.map(({ label, count, href }) => (
              <div key={label}>
                <dt><Link href={href}>{label}</Link></dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <nav aria-label="Other admin workflows" className="admin-card admin-dashboard-footer">
        <Link href="/admin/payments#payout-setup">Provider payout setup →</Link>
        <Link href="/admin/operations#audit">Moderation history &rarr;</Link>
      </nav>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <AdminWorkspaceNav current="overview">
      <Suspense fallback={
        <div className="admin-dashboard" role="status" aria-label="Loading agency overview" aria-busy="true">
          <div className="ui-skeleton h-12 max-w-md rounded-lg" />
          <div className="admin-dashboard-grid">
            <div className="ui-skeleton h-96 rounded-xl" />
            <div className="ui-skeleton h-56 rounded-xl" />
          </div>
        </div>
      }>
        <AdminOverviewContent />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
