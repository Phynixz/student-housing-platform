import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertyCard from "@/components/portal/PropertyCard";
import ReadOnlyNotice from "@/components/portal/ReadOnlyNotice";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildPortfolioMetrics,
  getLandlordWorkspace,
} from "@/lib/data/landlord-portal";
import { formatNumber, formatPercent } from "@/lib/format";

export const metadata: Metadata = {
  title: "My Properties",
};

async function PropertiesContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [query, { provider }] = await Promise.all([
    searchParams,
    requireLandlord(),
  ]);
  const workspace = await getLandlordWorkspace(provider.id);
  const metrics = buildPortfolioMetrics(
    workspace.properties,
    workspace.payments,
    workspace.inspections,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Portfolio"
        title="My Properties"
        description="Select a hostel to view its information, complete its details and amenities, and follow agency review. De Crown Agency manages room inventory and operations."
        actions={
          <Link
            href="/provider/properties/new"
            className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
          >
            Register a hostel
          </Link>
        }
      />

      {query.error ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--portal-red)]/20 bg-[var(--portal-red-soft)] px-4 py-3 text-sm text-[var(--portal-red)]"
        >
          {query.error}
        </p>
      ) : null}

      <DataWarning warnings={workspace.warnings} />
      <ReadOnlyNotice>
        Room and occupancy figures currently reflect legacy room-type aggregates,
        not agency-verified physical-room records.
      </ReadOnlyNotice>

      {metrics.propertyCount === 0 ? (
        <EmptyState
          title="No properties yet"
          description="Submit your hostel details for agency review. De Crown Agency will manage room registration and operational records."
          action={
            <Link
              href="/provider/properties/new"
              className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Register your hostel
            </Link>
          }
        />
      ) : (
        <>
          <dl className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl border border-[var(--portal-line)] bg-white px-5 py-3.5 text-xs text-[var(--portal-muted)]">
            <div className="flex items-baseline gap-1.5">
              <dt>Properties</dt>
              <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.propertyCount)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Rooms</dt>
              <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.totalRooms)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Occupied</dt>
              <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.occupiedRooms)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Available</dt>
              <dd className="portal-tabular font-semibold text-[var(--portal-green)]">
                {formatNumber(metrics.availableRooms)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Portfolio occupancy</dt>
              <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                {formatPercent(metrics.occupancyRate)}
              </dd>
            </div>
          </dl>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {metrics.perProperty.map(({ property, metrics: propertyMetrics }) => (
              <PropertyCard
                key={property.id}
                property={property}
                metrics={propertyMetrics}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertiesContent searchParams={searchParams} />
    </Suspense>
  );
}
