import {DashboardActivity} from "@/components/admin/Activity";
import { Suspense } from "react";
import Link from "next/link";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { requireAdmin } from "@/lib/data/admin";
import { isSupabaseSecretKeyConfigured, supabaseSecretRest } from "@/lib/supabase/secret-rest";

async function AdminOverviewContent() {
  await requireAdmin("/admin");
  const counts = isSupabaseSecretKeyConfigured()
    ? await supabaseSecretRest<Record<string, number>>("rpc/admin_overview_counts", {
        method: "POST",
        body: "{}",
      }).catch(() => null)
    : null;
  if (!counts) return <AdminDataUnavailable section="Agency overview" />;
  const queues = [
    {
      label: "Applications",
      detail: "Student applications awaiting review",
      href: "/admin/applications",
      count: counts.applications,
    },
    {
      label: "Inspections",
      detail: "Requested visits awaiting a response",
      href: "/admin/inspections",
      count: counts.inspections,
    },
    {
      label: "Room payment exceptions",
      detail: "Checkout attempts that need reconciliation or allocation recovery",
      href: "/admin/payments#room-payments",
      count: counts.exceptions,
    },
    {
      label: "Provider verification",
      detail: "Landlords, agents and property managers",
      href: "/admin/reviews?queue=providers",
      count: counts.providers,
    },
    {
      label: "Listing submissions",
      detail: "Listings awaiting a publication decision",
      href: "/admin/reviews?queue=properties",
      count: counts.listings,
    },
    {
      label: "Property detail changes",
      detail: "Updated information and photos",
      href: "/admin/reviews?queue=property-details&detailStatus=pending_review",
      count: counts.details,
    },
    {
      label: "Property reports",
      detail: "Open reports and reports under review",
      href: "/admin/operations#reports",
      count: counts.reports,
    },
    {
      label: "Support requests",
      detail: "Open requests and requests in progress",
      href: "/admin/operations#support",
      count: counts.support,
    },
    {
      label: "Room capacity checks",
      detail: "Registered rooms awaiting capacity verification",
      href: "/admin/inventory#capacity-checks",
      count: counts.capacity,
    },
  ];

  const metrics = [
    {
      label: "Published properties",
      count: counts.published,
      href: "/admin/properties",
    },
    {
      label: "Registered physical rooms",
      count: counts.rooms,
      href: "/admin/inventory#rooms",
    },
    {
      label: "Open academic sessions",
      count: counts.sessions,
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
            {queues.map(({ href, label, detail, count }) => (
              <li key={href}>
                <Link href={href} className="admin-queue-link">
                  <span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </span>
                  <span
                    className="admin-queue-count"
                    data-attention={count !== null && count > 0}
                    data-unavailable={count === null}
                  >
                    {count}
                  </span>
                  <span aria-hidden="true" className="admin-arrow">
                    →
                  </span>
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
                <dt>
                  <Link href={href}>{label}</Link>
                </dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <Suspense fallback={null}><DashboardActivity/></Suspense>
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
      <Suspense
        fallback={
          <div
            className="admin-dashboard"
            role="status"
            aria-label="Loading agency overview"
            aria-busy="true"
          >
            <div className="ui-skeleton h-12 max-w-md rounded-lg" />
            <div className="admin-dashboard-grid">
              <div className="ui-skeleton h-96 rounded-xl" />
              <div className="ui-skeleton h-56 rounded-xl" />
            </div>
          </div>
        }
      >
        <AdminOverviewContent />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
