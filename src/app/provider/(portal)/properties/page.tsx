import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import RefreshReviewStatus from "@/components/provider/RefreshReviewStatus";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertyCard from "@/components/portal/PropertyCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildPortfolioMetrics,
  getLandlordProperties,
} from "@/lib/data/landlord-portal";
import {
  getLatestPropertyDetailsStatuses,
  type PropertyDetailsStatus,
} from "@/lib/data/property-details";
import { publicationStatusMeta } from "@/lib/portal-status";
import { formatNumber } from "@/lib/format";
import { detailsReviewMeta } from "@/lib/provider/listing-progress";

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
  const properties = await getLandlordProperties(provider.id);
  const detailsResult = await getLatestPropertyDetailsStatuses(
    properties.map((property) => property.id),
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
    detailsResult.status === "available" &&
    (query.details === "not_submitted" ||
      allowedDetailsStatuses.includes(query.details as PropertyDetailsStatus))
    ? query.details
    : "all";
  const normalizedSearch = query.q?.trim().toLocaleLowerCase() ?? "";
  const filteredProperties = properties.filter((property) => {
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
  const metrics = buildPortfolioMetrics(filteredProperties, [], []);
  const hasFilters = Boolean(normalizedSearch || listingStatus !== "all" || detailsStatus !== "all");

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Properties"
        description="Find a hostel, update its listing or check its agency review status."
        actions={
          properties.length > 0 ? (
            <>
            {properties.some((property) => property.publication_status === "pending_review") || [...latestDetailsByProperty.values()].some((details) => details.status === "pending_review" || (details.status === "approved" && details.photo_paths?.length > 0 && !details.photos_published_at)) ? <RefreshReviewStatus /> : null}
            <Link
              href="/provider/properties/new"
              className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Register a hostel
            </Link>
            </>
          ) : null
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

      {detailsResult.status === "unavailable" ? (
        <p
          role="status"
          className="border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Details review status is temporarily unavailable. You can still search and filter by listing status.
        </p>
      ) : null}
      {properties.length === 0 ? (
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
            className="grid gap-3 rounded-2xl border border-[var(--portal-line)] bg-white p-4 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto]"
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
                className="portal-select w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
              >
                <option value="all">All listings</option>
                {allowedListingStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status === "draft" ? "Listing not submitted" : status === "pending_review" ? "Listing awaiting approval" : publicationStatusMeta(status).label}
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
                className="portal-select w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)] disabled:bg-[var(--portal-paper)]"
              >
                <option value="all">All details</option>
                <option value="not_submitted">Not submitted</option>
                {allowedDetailsStatuses.map((status) => (
                  <option key={status} value={status}>
                    {detailsReviewMeta[status].label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
              >
                Apply filters
              </button>
              {hasFilters ? (
                <Link
                  href="/provider/properties"
                  className="inline-flex min-h-11 items-center justify-center px-2 text-sm font-semibold text-[var(--portal-muted)] underline-offset-4 hover:text-[var(--portal-navy)] hover:underline"
                >
                  Clear filters
                </Link>
              ) : null}
            </div>
          </form>

          {metrics.propertyCount === 0 ? (
            <EmptyState
              title="No properties match"
              description="Try a different search or status filter."
            />
          ) : (
            <section aria-labelledby="property-list-title">
              <div className="flex items-end justify-between gap-4 border-b border-[var(--portal-line)] pb-3">
                <h2 id="property-list-title" className="font-serif text-2xl font-semibold text-[var(--portal-navy)]">
                  Portfolio
                </h2>
                <p className="text-sm text-[var(--portal-muted)]">
                  {formatNumber(metrics.propertyCount)}{" "}
                  {metrics.propertyCount === 1 ? "property" : "properties"}
                </p>
              </div>
              <p className="mt-3 text-xs leading-5 text-[var(--portal-muted)]">
                Occupancy uses verified physical rooms. A shared room may be occupied and still have available places.
              </p>
              <div className="mt-4 space-y-3">
                {metrics.perProperty.map(({ property, metrics: propertyMetrics }) => {
                  const details = latestDetailsByProperty.get(property.id);
                  return (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      metrics={propertyMetrics}
                      detailsStatus={detailsResult.status === "available" ? details?.status ?? null : undefined}
                      detailsFeedback={details?.feedback}
                      photoPublicationPending={details?.status === "approved" && Boolean(details.photo_paths?.length) && !details.photos_published_at}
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
