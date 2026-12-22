import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import OccupancyBar from "@/components/portal/OccupancyBar";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";
import StatCard from "@/components/portal/StatCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildPortfolioMetrics,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { isPubliclyLive } from "@/lib/portal-status";

export const metadata: Metadata = {
  title: "Property Performance",
};

interface PerformancePageProps {
  searchParams: Promise<{
    property?: string;
  }>;
}

async function PerformanceContent({ searchParams }: PerformancePageProps) {
  const [{ provider }, query] = await Promise.all([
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
  const liveCount = scoped.properties.filter(isPubliclyLive).length;
  const reportsHref = scopedId
    ? `/provider/reports?property=${encodeURIComponent(scopedId)}`
    : "/provider/reports";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Performance"
        title="Property Performance"
        description={
          scopedProperty
            ? `Occupancy and verified revenue for ${scopedProperty.name}.`
            : "Occupancy and verified revenue across your portfolio, calculated only from recorded platform data."
        }
        actions={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <PropertySwitcher
              properties={toPropertyOptions(workspace.properties)}
              selectedId={scopedId}
              basePath="/provider/performance"
            />
            <Link
              href={reportsHref}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--portal-line)] bg-white px-4 text-sm font-semibold text-[var(--portal-navy)] transition hover:border-[var(--portal-line-strong)]"
            >
              Open reports
            </Link>
          </div>
        }
      />

      <DataWarning warnings={workspace.warnings} />

      {metrics.propertyCount === 0 ? (
        <EmptyState
          title="No performance data yet"
          description="Performance indicators appear once a property has room types and is being managed by De Crown."
          action={
            <Link
              href="/provider/properties/new"
              className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Register a hostel
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Portfolio occupancy"
              value={formatPercent(metrics.occupancyRate)}
              detail={`${formatNumber(metrics.occupiedRooms)} of ${formatNumber(
                metrics.totalRooms,
              )} rooms occupied`}
              emphasis="positive"
            />
            <StatCard
              label="Verified revenue"
              value={formatCurrency(metrics.verifiedRevenue)}
              detail={`${formatNumber(
                metrics.verifiedPaymentCount,
              )} verified ${metrics.verifiedPaymentCount === 1 ? "payment" : "payments"}`}
            />
            <StatCard
              label="Available rooms"
              value={formatNumber(metrics.availableRooms)}
              detail={`Across ${formatNumber(metrics.propertyCount)} ${
                metrics.propertyCount === 1 ? "property" : "properties"
              }`}
            />
            <StatCard
              label="Live listings"
              value={formatNumber(liveCount)}
              detail={`${formatNumber(
                metrics.openInspections,
              )} open inspections · ${formatNumber(
                metrics.completedInspections,
              )} completed`}
            />
          </div>

          <SectionCard
            title="Occupancy by property"
            description="Occupancy counts rooms with a confirmed allocation for the selected booking period. A shared room can still have available places."
            bodyClassName="p-0"
          >
            <div className="hidden md:block">
              <div className="portal-table-wrap" role="region" aria-label="Occupancy by property" tabIndex={0}>
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      <th scope="col" className="px-5 py-3">
                        Property
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Total rooms
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Occupied
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Available
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Occupancy
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-line)]">
                    {metrics.perProperty.map(({ property, metrics: item }) => (
                      <tr key={property.id}>
                        <td className="px-5 py-4">
                          <Link
                            href={`/provider/properties/${property.id}`}
                            className="font-semibold text-[var(--portal-ink)] underline-offset-4 hover:underline"
                          >
                            {property.name}
                          </Link>
                          <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                            {property.universities?.name ?? "University not set"}{" "}
                            · {property.area}
                          </p>
                        </td>
                        <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                          {formatNumber(item.totalRooms)}
                        </td>
                        <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                          {formatNumber(item.occupiedRooms)}
                        </td>
                        <td className="portal-tabular px-4 py-4 font-semibold text-[var(--portal-green)]">
                          {formatNumber(item.availableRooms)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="w-36">
                            <OccupancyBar
                              value={item.occupancyRate}
                              detail={formatPercent(item.occupancyRate)}
                              size="sm"
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-[var(--portal-line)] md:hidden">
              {metrics.perProperty.map(({ property, metrics: item }) => (
                <li key={property.id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/provider/properties/${property.id}`}
                        className="font-semibold text-[var(--portal-ink)] underline-offset-4 hover:underline"
                      >
                        {property.name}
                      </Link>
                      <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                        {property.area}
                      </p>
                    </div>
                    <p className="portal-tabular text-sm font-semibold text-[var(--portal-navy)]">
                      {formatPercent(item.occupancyRate)}
                    </p>
                  </div>
                  <div className="mt-3">
                    <OccupancyBar
                      value={item.occupancyRate}
                      detail={`${formatNumber(
                        item.occupiedRooms,
                      )} occupied · ${formatNumber(item.availableRooms)} available`}
                      size="sm"
                    />
                  </div>
                  <p className="mt-2 text-xs text-[var(--portal-muted)]">
                    {formatNumber(item.totalRooms)} total rooms
                  </p>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            title="Revenue by property"
            description="Only payments verified through the platform are counted as revenue."
            bodyClassName="p-0"
          >
            <div className="portal-table-wrap" role="region" aria-label="Revenue by property" tabIndex={0}>
              <table className="landlord-table">
                <thead>
                  <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    <th scope="col" className="px-5 py-3">
                      Property
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Verified revenue
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Verified payments
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Pending
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--portal-line)]">
                  {metrics.perProperty.map(({ property, metrics: item }) => (
                    <tr key={property.id}>
                      <td data-label="Property" className="px-5 py-4">
                        <Link
                          href={`/provider/properties/${property.id}`}
                          className="font-semibold text-[var(--portal-ink)] underline-offset-4 hover:underline"
                        >
                          {property.name}
                        </Link>
                      </td>
                      <td data-label="Verified revenue" className="portal-tabular px-4 py-4 font-semibold text-[var(--portal-navy)]">
                        {formatCurrency(item.verifiedRevenue)}
                      </td>
                      <td data-label="Verified payments" className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                        {formatNumber(item.verifiedPaymentCount)}
                      </td>
                      <td data-label="Pending" className="portal-tabular px-5 py-4 text-[var(--portal-muted)]">
                        {formatCurrency(item.pendingRevenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--portal-line-strong)] bg-[var(--portal-paper)] text-sm">
                    <th scope="row" className="px-5 py-3 text-left font-semibold text-[var(--portal-ink)]">
                      Total
                    </th>
                    <td data-label="Verified revenue" className="portal-tabular px-4 py-3 font-semibold text-[var(--portal-navy)]">
                      {formatCurrency(metrics.verifiedRevenue)}
                    </td>
                    <td data-label="Verified payments" className="portal-tabular px-4 py-3 font-semibold text-[var(--portal-ink)]">
                      {formatNumber(metrics.verifiedPaymentCount)}
                    </td>
                    <td data-label="Pending" className="portal-tabular px-5 py-3 font-semibold text-[var(--portal-muted)]">
                      {formatCurrency(metrics.pendingRevenue)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </SectionCard>

          <p className="rounded-2xl border border-[var(--portal-line)] bg-white px-5 py-4 text-xs leading-5 text-[var(--portal-muted)]">
            <span className="font-semibold text-[var(--portal-ink)]">
              How these figures are calculated.
            </span>{" "}
            A verified room with a confirmed allocation counts as occupied, even if it also has places available.
            Verified revenue sums payments with a verified status; pending
            amounts are not revenue. No forecasts, estimates or comparisons are
            added. Figures are not a payout statement.
          </p>
        </>
      )}
    </div>
  );
}

export default function PerformancePage({ searchParams }: PerformancePageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PerformanceContent searchParams={searchParams} />
    </Suspense>
  );
}
