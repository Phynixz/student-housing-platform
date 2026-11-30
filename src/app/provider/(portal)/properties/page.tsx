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
import {
  getLatestPropertyDetailsStatuses,
  type PropertyDetailsStatus,
} from "@/lib/data/property-details";
import { publicationStatusMeta } from "@/lib/portal-status";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "My Properties",
};

async function PropertiesContent({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    q?: string;
    listing?: string;
    details?: string;
  }>;
}) {
  const [query, { provider }] = await Promise.all([
    searchParams,
    requireLandlord(),
  ]);
  const workspace = await getLandlordWorkspace(provider.id);
  const detailsResult = await getLatestPropertyDetailsStatuses(
    workspace.properties.map((property) => property.id),
    provider.id,
  );
  const latestDetailsByProperty = new Map(
    detailsResult.status === "available"
      ? detailsResult.submissions.map((submission) => [
          submission.property_id,
          submission,
        ])
      : [],
  );
  const allowedListingStatuses = [
    "draft",
    "pending_review",
    "published",
    "rejected",
    "archived",
  ] as const;
  const allowedDetailsStatuses: PropertyDetailsStatus[] = [
    "draft",
    "pending_review",
    "changes_requested",
    "approved",
    "rejected",
  ];
  const listingStatus = allowedListingStatuses.includes(
    query.listing as (typeof allowedListingStatuses)[number],
  )
    ? query.listing
    : "all";
  const detailsStatus =
    query.details === "not_submitted" ||
    allowedDetailsStatuses.includes(query.details as PropertyDetailsStatus)
    ? query.details
    : "all";
  const normalizedSearch = query.q?.trim().toLocaleLowerCase() ?? "";
  const filteredProperties = workspace.properties.filter((property) => {
    const matchesSearch =
      !normalizedSearch ||
      [
        property.name,
        property.area,
        property.universities?.name ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    const matchesListing =
      listingStatus === "all" || property.publication_status === listingStatus;
    const details = latestDetailsByProperty.get(property.id);
    const matchesDetails =
      detailsStatus === "all" ||
      (detailsStatus === "not_submitted"
        ? !details
        : details?.status === detailsStatus);

    return matchesSearch && matchesListing && matchesDetails;
  });
  const metrics = buildPortfolioMetrics(
    filteredProperties,
    workspace.payments,
    workspace.inspections,
  );

  return (
    <div className="space-y-8">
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
      {detailsResult.status === "unavailable" ? (
        <p
          role="status"
          className="border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Details-review filters are unavailable until the property submission
          database migration is configured.
        </p>
      ) : null}
      <ReadOnlyNotice>
        Room and occupancy figures currently reflect legacy room-type aggregates,
        not agency-verified physical-room records.
      </ReadOnlyNotice>

      {workspace.properties.length === 0 ? (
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
          <form
            method="get"
            className="grid gap-3 border-y border-[var(--portal-line)] py-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(150px,0.7fr)_minmax(170px,0.8fr)_auto_auto] sm:items-end"
          >
            <label>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
                Search properties
              </span>
              <input
                type="search"
                name="q"
                defaultValue={query.q}
                placeholder="Name, area or university"
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
                Listing status
              </span>
              <select
                name="listing"
                defaultValue={listingStatus}
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
              >
                <option value="all">All listings</option>
                {allowedListingStatuses.map((status) => (
                  <option key={status} value={status}>
                    {publicationStatusMeta(status).label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
                Details review
              </span>
              <select
                name="details"
                defaultValue={detailsStatus}
                disabled={detailsResult.status === "unavailable"}
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)] disabled:bg-[var(--portal-paper)]"
              >
                <option value="all">All details</option>
                <option value="not_submitted">Not submitted</option>
                {allowedDetailsStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Apply filters
            </button>
            <Link
              href="/provider/properties"
              className="inline-flex min-h-10 items-center justify-center text-sm font-semibold text-[var(--portal-muted)] underline-offset-4 hover:text-[var(--portal-navy)] hover:underline"
            >
              Clear
            </Link>
          </form>

          {metrics.propertyCount === 0 ? (
            <EmptyState
              title="No properties match"
              description="Try a different search or status filter."
            />
          ) : (
            <section aria-labelledby="property-list-title">
              <div className="flex items-end justify-between gap-4 border-b border-[var(--portal-line)] pb-3">
            <h2
              id="property-list-title"
              className="font-serif text-2xl font-semibold text-[var(--portal-navy)]"
            >
              Portfolio
            </h2>
            <p className="text-sm text-[var(--portal-muted)]">
              {formatNumber(metrics.propertyCount)}{" "}
              {metrics.propertyCount === 1 ? "property" : "properties"}
            </p>
              </div>
              <div>
                {metrics.perProperty.map(({ property, metrics: propertyMetrics }) => {
                  const details = latestDetailsByProperty.get(property.id);
                  return (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      metrics={propertyMetrics}
                      detailsStatus={details?.status}
                      detailsFeedback={details?.feedback}
                    />
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    q?: string;
    listing?: string;
    details?: string;
  }>;
}) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertiesContent searchParams={searchParams} />
    </Suspense>
  );
}
