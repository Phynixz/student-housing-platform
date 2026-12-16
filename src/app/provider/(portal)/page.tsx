import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import StatusPill from "@/components/portal/StatusPill";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  buildPortfolioMetrics,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { getLatestPropertyDetailsStatuses } from "@/lib/data/property-details";
import { formatCurrency, formatNumber } from "@/lib/format";
import { isPubliclyLive, publicationStatusMeta } from "@/lib/portal-status";
import { propertyImagePublicUrl } from "@/lib/property-images";
import { detailsReviewMeta, getPropertyNextAction } from "@/lib/provider/listing-progress";

export const metadata: Metadata = {
  title: "Dashboard",
};

interface DashboardPageProps {
  searchParams: Promise<{
    property?: string;
  }>;
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const [{ provider }, query] = await Promise.all([
    requireLandlord(),
    searchParams,
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const scopedProperty = resolvePropertyScope(workspace, query.property);
  const scopedId = scopedProperty?.id ?? null;
  const scoped = scopeLandlordWorkspace(workspace, scopedId);
  const detailStatusesResult = await getLatestPropertyDetailsStatuses(
    scoped.properties.map((property) => property.id),
    provider.id,
  );
  const latestDetailsByProperty = new Map(
    detailStatusesResult.status === "available"
      ? detailStatusesResult.submissions.map((submission) => [
          submission.property_id,
          submission,
        ])
      : [],
  );
  const metrics = buildPortfolioMetrics(
    scoped.properties,
    scoped.payments,
    scoped.inspections,
  );
  const activity = buildActivityEvents(scoped).slice(0, 5);
  const nextActions = scoped.properties.flatMap((property) => {
    const details = latestDetailsByProperty.get(property.id);
    const action = getPropertyNextAction(
      property,
      detailStatusesResult.status === "available" ? details?.status ?? null : undefined,
      details?.status === "approved" && Boolean(details.photo_paths?.length) && !details.photos_published_at,
    );
    return action ? [{ property, action }] : [];
  }).sort((a, b) => a.action.priority - b.action.priority);
  const primary = nextActions[0];
  const paymentsAvailable = !workspace.warnings.includes("payments");
  const inspectionsAvailable = !workspace.warnings.includes("inspections");
  const publishedCount = scoped.properties.filter((property) => isPubliclyLive(property) && property.room_types.length > 0).length;
  const listingReviewCount = scoped.properties.filter((property) => property.publication_status === "pending_review").length;
  const detailsReviewCount = [...latestDetailsByProperty.values()].filter(({ status }) => status === "pending_review").length;
  const statusRows = [
    { label: "Public listings", value: publishedCount },
    { label: "Listings under review", value: listingReviewCount },
    { label: "Details under review", value: detailStatusesResult.status === "available" ? detailsReviewCount : null },
  ];

  const activityHref = scopedId
    ? `/provider/activity?property=${encodeURIComponent(scopedId)}`
    : "/provider/activity";
  const propertiesHref = scopedId
    ? `/provider/properties/${scopedId}`
    : "/provider/properties";

  return (
    <div className="space-y-8">
      <header className="rounded-xl border border-[#cbd8e8] bg-[#eaf1f8] p-5 sm:p-7">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.15em] text-[var(--portal-blue)]">
          {provider.display_name?.trim() || "Landlord portal"}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words font-serif text-4xl font-medium tracking-tight text-[var(--portal-navy)] sm:text-5xl">Listing workspace</h1>
            <p className="mt-2 text-sm leading-6 text-[var(--portal-muted)]">
              {scopedProperty ? `Showing agency reviews and records for ${scopedProperty.name}.` : "Prepare listings, respond to agency feedback and monitor your properties."}
            </p>
          </div>
          {workspace.properties.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {workspace.properties.length > 1 ? (
                <PropertySwitcher properties={toPropertyOptions(workspace.properties)} selectedId={scopedId} basePath="/provider" />
              ) : null}
              <Link href="/provider/properties/new" className="inline-flex min-h-11 items-center rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-bold text-white hover:bg-[var(--portal-blue)]">Register a hostel</Link>
            </div>
          ) : null}
        </div>
      </header>

      <DataWarning warnings={workspace.warnings} />
      {detailStatusesResult.status === "unavailable" ? (
        <p
          role="status"
          className="border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Details review status is temporarily unavailable.
        </p>
      ) : null}
      <div className="grid items-start gap-4 min-[820px]:grid-cols-[minmax(0,1.6fr)_minmax(15rem,1fr)]">
        <section aria-labelledby="landlord-next-action" className="overflow-hidden rounded-xl border border-[var(--portal-line)] bg-white">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--portal-line)] bg-[var(--midnight)] px-5 py-4 text-white sm:px-6">
            <h2 id="landlord-next-action" className="font-serif text-2xl font-medium">Needs your attention</h2>
            {primary ? <span className="text-xs font-semibold text-[#f2c572]">{nextActions.length} {nextActions.length === 1 ? "property" : "properties"}</span> : null}
          </div>
          {primary ? (
            <ul className="divide-y divide-[var(--portal-line)] px-5 sm:px-6">
              {nextActions.slice(0, 5).map(({ property, action }) => (
                <li key={property.id}>
                  <Link href={action.href} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm text-[var(--portal-navy)] hover:underline">
                    <span className="min-w-0">
                      <strong className="block break-words">{property.name}</strong>
                      <span className="mt-1 block leading-5 text-[var(--portal-muted)]">{action.label}</span>
                    </span>
                    <span aria-hidden="true" className="grid size-8 place-items-center rounded-md bg-[var(--portal-blue-soft)] font-bold">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-6 sm:px-6">
              <h3 className="font-serif text-xl text-[var(--portal-navy)]">{metrics.propertyCount ? "No open listing tasks" : "Register your first hostel"}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--portal-muted)]">{metrics.propertyCount ? "Check agency activity for updates on submitted listings." : "Save the hostel information, propose rent and add photos before sending your listing to De Crown Agency."}</p>
              <Link href={metrics.propertyCount ? activityHref : "/provider/properties/new"} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white">
                {metrics.propertyCount ? "View agency activity" : "Register a hostel"}
              </Link>
            </div>
          )}
        </section>
        {metrics.propertyCount > 0 ? (
          <section aria-labelledby="listing-status-summary" className="rounded-xl border border-[var(--portal-line)] bg-white px-5 py-4 sm:px-6">
            <h2 id="listing-status-summary" className="font-serif text-2xl text-[var(--portal-navy)]">Listing status</h2>
            <dl className="mt-2 divide-y divide-[var(--portal-line)]">
              {statusRows.map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-sm text-[var(--portal-muted)]">{label}</dt>
                  <dd className="font-mono text-sm font-bold text-[var(--portal-navy)]">{value === null ? "Unavailable" : formatNumber(value)}</dd>
                </div>
              ))}
            </dl>
            <Link href={propertiesHref} className="inline-flex min-h-10 items-center text-sm font-semibold text-[var(--portal-navy)] underline decoration-[var(--portal-orange)] underline-offset-4">{scopedId ? "Open property" : "Open property directory"}</Link>
          </section>
        ) : null}
      </div>
      {metrics.propertyCount > 0 ? (
        <>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
            <section aria-labelledby="portfolio-title" className="rounded-xl border border-[var(--portal-line)] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--portal-line)] pb-3">
                <div>
                  <h2
                    id="portfolio-title"
                    className="mt-1 font-serif text-2xl font-semibold text-[var(--portal-navy)]"
                  >
                    Portfolio
                  </h2>
                </div>
                <Link
                  href={propertiesHref}
                  className="text-sm font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                >
                  {scopedId ? "Open property" : "View all properties"}
                </Link>
              </div>

              <ul className="divide-y divide-[var(--portal-line)]">
                {metrics.perProperty.slice(0, 5).map(({ property, metrics: item }) => {
                  const publication = publicationStatusMeta(
                    property.publication_status,
                  );
                  const detailsReview = latestDetailsByProperty.get(property.id);
                  const cover = property.property_images[0];

                  return (
                    <li key={property.id}>
                      <Link
                        href={`/provider/properties/${property.id}`}
                        className="group grid grid-cols-[88px_minmax(0,1fr)] items-center gap-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-orange)] sm:grid-cols-[112px_minmax(0,1fr)_auto]"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--portal-sand)]">
                          {cover ? (
                            <Image
                              src={propertyImagePublicUrl(cover.storage_path)}
                              alt={cover.alt_text || `${property.name} property`}
                              fill
                              sizes="112px"
                              className="object-cover"
                              unoptimized
                            />
                          ) : (
                            <span className="flex h-full items-center justify-center font-serif text-2xl text-[var(--portal-navy)]/50">
                              {property.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <span className="min-w-0">
                          <span className="block truncate text-base font-semibold text-[var(--portal-navy)] group-hover:underline">
                            {property.name}
                          </span>
                          <span className="mt-1 block truncate text-sm text-[var(--portal-muted)]">
                            {property.universities?.name ?? "University not set"}
                            {" · "}
                            {property.area}
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <StatusPill
                              label={publication.label}
                              tone={publication.tone}
                            />
                            <StatusPill
                              label={
                                detailsReview
                                  ? detailsReviewMeta[detailsReview.status].label
                                  : detailStatusesResult.status === "available"
                                    ? "Details not submitted"
                                    : "Details status unavailable"
                              }
                              tone={
                                detailsReview
                                  ? detailsReviewMeta[detailsReview.status].tone
                                  : "neutral"
                              }
                            />
                            <span className="text-xs text-[var(--portal-muted)]">
                              {formatNumber(item.roomTypeCount)}{" "}
                              {item.roomTypeCount === 1 ? "room type" : "room types"}
                            </span>
                          </span>
                          {detailsReview?.feedback ? (
                            <span className="mt-1.5 block line-clamp-2 text-xs leading-5 text-[var(--portal-muted)]">
                              Agency feedback: {detailsReview.feedback}
                            </span>
                          ) : null}
                        </span>
                        <span className="hidden text-sm font-semibold text-[var(--portal-navy)] sm:block">
                          Open property
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {metrics.perProperty.length > 5 ? (
                <Link
                  href={propertiesHref}
                  className="mt-3 inline-flex text-sm font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                >
                  See all {formatNumber(metrics.propertyCount)} properties
                </Link>
              ) : null}
            </section>

            <aside className="space-y-5">
              <section aria-labelledby="activity-title" className="rounded-xl border border-[var(--portal-line)] bg-white p-5">
                <div className="border-b border-[var(--portal-line)] pb-3">
                  <h2
                    id="activity-title"
                    className="mt-1 font-serif text-xl font-semibold text-[var(--portal-navy)]"
                  >
                    Agency activity
                  </h2>
                </div>
                <div className="pt-4">
                  <ActivityFeed
                    events={activity}
                    emptyLabel="Agency activity will appear here as it is recorded."
                  />
                  <Link
                    href={activityHref}
                    className="mt-4 inline-flex text-sm font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                  >
                    View activity
                  </Link>
                </div>
              </section>

              <section aria-labelledby="accounting-title" className="rounded-xl border border-[var(--portal-line)] bg-white p-5">
                <div className="border-b border-[var(--portal-line)] pb-3">
                  <h2
                    id="accounting-title"
                    className="mt-1 font-serif text-xl font-semibold text-[var(--portal-navy)]"
                  >
                    Payments and inspections
                  </h2>
                </div>
                <dl className="divide-y divide-[var(--portal-line)] text-sm">
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Verified payments
                    </dt>
                    <dd className="portal-tabular text-right font-semibold text-[var(--portal-ink)]">
                      {paymentsAvailable ? formatCurrency(metrics.verifiedRevenue) : "Unavailable"}
                      {paymentsAvailable ? (
                        <span className="mt-0.5 block text-xs font-normal text-[var(--portal-muted)]">
                          {formatNumber(metrics.verifiedPaymentCount)} recorded
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Pending payments
                    </dt>
                    <dd className="portal-tabular text-right font-semibold text-[var(--portal-ink)]">
                      {paymentsAvailable ? formatCurrency(metrics.pendingRevenue) : "Unavailable"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Open inspections
                    </dt>
                    <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                      {inspectionsAvailable ? formatNumber(metrics.openInspections) : "Unavailable"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs leading-5 text-[var(--portal-muted)]">
                  Payment records are informational, not a payout or settlement
                  statement.
                </p>
              </section>
            </aside>
          </div>
        </>
      ) : null}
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
