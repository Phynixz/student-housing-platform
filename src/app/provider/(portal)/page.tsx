import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import OccupancyBar from "@/components/portal/OccupancyBar";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import ReadOnlyNotice from "@/components/portal/ReadOnlyNotice";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";
import StatCard from "@/components/portal/StatCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  buildPortfolioMetrics,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";

export const metadata: Metadata = {
  title: "Dashboard",
};

interface DashboardPageProps {
  searchParams: Promise<{
    property?: string;
  }>;
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const [{ user, profile, provider }, query] = await Promise.all([
    requireLandlord(),
    searchParams,
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const scopedProperty = resolvePropertyScope(workspace, query.property);
  const scopedId = scopedProperty?.id ?? null;
  const scoped = scopeLandlordWorkspace(workspace, scopedId);
  const metrics = buildPortfolioMetrics(
    scoped.properties,
    scoped.payments,
    scoped.inspections,
  );
  const activity = buildActivityEvents(scoped).slice(0, 6);
  const firstName = (
    profile?.full_name?.trim() ||
    user.email?.split("@")[0] ||
    "there"
  ).split(/\s+/)[0];

  const activityHref = scopedId
    ? `/provider/activity?property=${encodeURIComponent(scopedId)}`
    : "/provider/activity";
  const propertiesHref = scopedId
    ? `/provider/properties/${scopedId}`
    : "/provider/properties";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${firstName}`}
        description={
          scopedProperty
            ? `Monitoring ${scopedProperty.name}. Switch back to all properties to see the full portfolio.`
            : "A read-only view of the properties De Crown Agency manages for you."
        }
        actions={
          <PropertySwitcher
            properties={toPropertyOptions(workspace.properties)}
            selectedId={scopedId}
            basePath="/provider"
          />
        }
      />

      <ReadOnlyNotice />
      <DataWarning warnings={workspace.warnings} />
      {metrics.propertyCount > 0 ? (
        <ReadOnlyNotice>
          Occupancy and availability figures are based on legacy room-type
          aggregates, not agency-verified physical-room records.
        </ReadOnlyNotice>
      ) : null}

      {metrics.propertyCount === 0 ? (
        <EmptyState
          title="Your portfolio is empty"
          description="Register your hostel for De Crown Agency review. The agency manages room inventory, availability and operations."
          action={
            <Link
              href="/provider/properties/new"
              className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Register a hostel
            </Link>
          }
          footnote="Landlords can monitor their own properties. Room registration, pricing approval, allocation, payments and maintenance operations stay with De Crown Agency."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Occupancy"
              value={formatPercent(metrics.occupancyRate)}
              detail={`${formatNumber(metrics.occupiedRooms)} occupied · ${formatNumber(
                metrics.availableRooms,
              )} available`}
              emphasis="positive"
            />
            <StatCard
              label="Total rooms"
              value={formatNumber(metrics.totalRooms)}
              detail={`${formatNumber(metrics.propertyCount)} ${
                metrics.propertyCount === 1 ? "property" : "properties"
              } · ${formatNumber(metrics.roomTypeCount)} room types`}
            />
            <StatCard
              label="Available rooms"
              value={formatNumber(metrics.availableRooms)}
              detail="Ready for new tenants"
            />
            <StatCard
              label="Verified revenue"
              value={formatCurrency(metrics.verifiedRevenue)}
              detail={`${formatNumber(
                metrics.verifiedPaymentCount,
              )} verified ${
                metrics.verifiedPaymentCount === 1 ? "payment" : "payments"
              }`}
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
            <SectionCard
              title="Recent agency activity"
              description="Inspections, payments and listing decisions recorded by the platform."
              action={
                <Link
                  href={activityHref}
                  className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                >
                  View all
                </Link>
              }
            >
              <ActivityFeed
                events={activity}
                emptyLabel="No agency activity has been recorded for this portfolio yet."
              />
            </SectionCard>

            <div className="space-y-6">
              <SectionCard
                title="Revenue summary"
                description="Verified payments recorded against your rooms."
              >
                <p className="portal-tabular text-3xl font-semibold tracking-tight text-[var(--portal-navy)]">
                  {formatCurrency(metrics.verifiedRevenue)}
                </p>
                <p className="mt-1 text-xs text-[var(--portal-muted)]">
                  Verified revenue · {formatNumber(metrics.verifiedPaymentCount)}{" "}
                  {metrics.verifiedPaymentCount === 1
                    ? "payment"
                    : "payments"}
                </p>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--portal-line)] pt-4">
                  <div>
                    <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      Pending
                    </dt>
                    <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
                      {formatCurrency(metrics.pendingRevenue)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      Open inspections
                    </dt>
                    <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
                      {formatNumber(metrics.openInspections)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-4 rounded-lg bg-[var(--portal-paper)] px-3 py-2.5 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
                  Totals reflect payments verified through the platform. They
                  are not a payout or settlement statement.
                </p>
              </SectionCard>

              <SectionCard
                title="Portfolio"
                description={
                  metrics.propertyCount === 1
                    ? "The property in this view."
                    : "Occupancy at a glance."
                }
                action={
                  <Link
                    href={propertiesHref}
                    className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                  >
                    {scopedId ? "Open property" : "All properties"}
                  </Link>
                }
                bodyClassName="p-3"
              >
                <ul className="space-y-1">
                  {metrics.perProperty.slice(0, 4).map(({ property, metrics: item }) => (
                    <li key={property.id}>
                      <Link
                        href={`/provider/properties/${property.id}`}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--portal-paper)]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--portal-sand)] text-xs font-bold text-[var(--portal-navy)]">
                          {property.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--portal-ink)]">
                            {property.name}
                          </span>
                          <span className="mt-0.5 block text-[0.68rem] text-[var(--portal-muted)]">
                            {property.area} · {formatNumber(item.availableRooms)}{" "}
                            of {formatNumber(item.totalRooms)} available
                          </span>
                          <span className="mt-1.5 block">
                            <OccupancyBar
                              value={item.occupancyRate}
                              size="sm"
                            />
                          </span>
                        </span>
                        <span className="portal-tabular shrink-0 text-xs font-semibold text-[var(--portal-navy)]">
                          {formatPercent(item.occupancyRate)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage({ searchParams }: DashboardPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
