import AccountUpdates from "@/components/AccountUpdates";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";
import StatCard from "@/components/portal/StatCard";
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
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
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
  const paymentsAvailable = !workspace.warnings.some(key => key === "payments" || key === "room collections");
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
      <AccountUpdates />
      <PageHeader
        eyebrow={provider.display_name?.trim() || "Landlord portal"}
        title="Listing workspace"
        description={
          scopedProperty
            ? `Showing agency reviews and records for ${scopedProperty.name}.`
            : "Prepare listings, respond to agency feedback and monitor your properties."
        }
        actions={
          workspace.properties.length > 0 ? (
            <>
              {workspace.properties.length > 1 ? (
                <PropertySwitcher
                  properties={toPropertyOptions(workspace.properties)}
                  selectedId={scopedId}
                  basePath="/provider"
                />
              ) : null}
              <Link
                href="/provider/properties/new"
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
              >
                Register a hostel
              </Link>
            </>
          ) : null
        }
      />

      <DataWarning warnings={workspace.warnings} />
      {detailStatusesResult.status === "unavailable" ? (
        <p
          role="status"
          className="rounded-xl border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Details review status is temporarily unavailable.
        </p>
      ) : null}

      <div className="grid items-start gap-5 min-[820px]:grid-cols-[minmax(0,1.6fr)_minmax(15rem,1fr)]">
        <section
          aria-labelledby="landlord-next-action"
          className="overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-white shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--portal-line)] bg-[var(--portal-navy-deep)] px-5 py-4 text-white sm:px-6">
            <div>
              <p className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-[#f2c572]">
                Priority queue
              </p>
              <h2 id="landlord-next-action" className="mt-0.5 font-serif text-2xl font-medium">
                Needs your attention
              </h2>
            </div>
            {primary ? (
              <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#f2c572]">
                {nextActions.length} {nextActions.length === 1 ? "property" : "properties"}
              </span>
            ) : null}
          </div>
          {primary ? (
            <ul className="divide-y divide-[var(--portal-line)] px-5 sm:px-6">
              {nextActions.slice(0, 5).map(({ property, action }, index) => (
                <li key={property.id}>
                  <Link
                    href={action.href}
                    className="group grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 py-3.5 text-sm text-[var(--portal-navy)]"
                  >
                    <span className="font-mono text-xs font-semibold text-[var(--portal-muted)]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0">
                      <strong className="block break-words font-semibold group-hover:underline">
                        {property.name}
                      </strong>
                      <span className="mt-0.5 block leading-5 text-[var(--portal-muted)]">
                        {action.label}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="grid size-8 place-items-center rounded-lg bg-[var(--portal-blue-soft)] font-bold text-[var(--portal-navy)] transition group-hover:bg-[var(--portal-navy)] group-hover:text-white"
                    >
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-6 sm:px-6">
              <h3 className="font-serif text-xl font-semibold text-[var(--portal-navy)]">
                {metrics.propertyCount ? "No open listing tasks" : "Register your first hostel"}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[var(--portal-muted)]">
                {metrics.propertyCount
                  ? "Check agency activity for updates on submitted listings."
                  : "Save the hostel information, propose rent and add photos before sending your listing to De Crown Agency."}
              </p>
              <Link
                href={metrics.propertyCount ? activityHref : "/provider/properties/new"}
                className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
              >
                {metrics.propertyCount ? "View agency activity" : "Register a hostel"}
              </Link>
            </div>
          )}
        </section>

        {metrics.propertyCount > 0 ? (
          <SectionCard
            title="Listing status"
            description="Current agency review and publication breakdown."
          >
            <dl className="divide-y divide-[var(--portal-line)]">
              {statusRows.map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <dt className="text-sm text-[var(--portal-muted)]">{label}</dt>
                  <dd className="portal-tabular font-mono text-sm font-bold text-[var(--portal-navy)]">
                    {value === null ? "Unavailable" : formatNumber(value)}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              href={propertiesHref}
              className="mt-4 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--portal-navy)] underline decoration-[var(--portal-orange)] underline-offset-4 hover:text-[var(--portal-blue)]"
            >
              {scopedId ? "Open property" : "Open property directory"}
            </Link>
          </SectionCard>
        ) : null}
      </div>

      {metrics.propertyCount > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Portfolio occupancy"
              value={formatPercent(metrics.occupancyRate)}
              detail={`${formatNumber(metrics.occupiedRooms)} of ${formatNumber(metrics.totalRooms)} rooms occupied`}
              emphasis="positive"
            />
            <StatCard
              label="Verified revenue"
              value={paymentsAvailable ? formatCurrency(metrics.verifiedRevenue) : "Unavailable"}
              detail={
                paymentsAvailable
                  ? `${formatNumber(metrics.verifiedPaymentCount)} recorded payments`
                  : "Payment records temporarily unavailable"
              }
            />
            <StatCard
              label="Open inspections"
              value={inspectionsAvailable ? formatNumber(metrics.openInspections) : "Unavailable"}
              detail={
                inspectionsAvailable
                  ? `${formatNumber(metrics.completedInspections)} completed`
                  : "Inspection records temporarily unavailable"
              }
            />
            <StatCard
              label="Public listings"
              value={formatNumber(publishedCount)}
              detail={`Out of ${formatNumber(metrics.propertyCount)} ${metrics.propertyCount === 1 ? "property" : "properties"}`}
            />
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
            <SectionCard
              title="Portfolio"
              action={
                <Link
                  href={propertiesHref}
                  className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                >
                  {scopedId ? "Open property" : "View all properties"}
                </Link>
              }
            >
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
                        className="group grid grid-cols-[88px_minmax(0,1fr)] items-center gap-4 py-4 first:pt-0 last:pb-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-orange)] sm:grid-cols-[112px_minmax(0,1fr)_auto]"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--portal-sand)]">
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
                          <span className="block truncate font-serif text-base font-semibold text-[var(--portal-navy)] group-hover:underline">
                            {property.name}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-[var(--portal-muted)]">
                            {property.universities?.name ?? "University not set"}
                            {" · "}
                            {property.area}
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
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
                            <span className="mt-2 block line-clamp-2 border-l-2 border-[var(--portal-amber)] pl-2.5 text-xs leading-5 text-[var(--portal-ink)]">
                              Agency feedback: {detailsReview.feedback}
                            </span>
                          ) : null}
                        </span>
                        <span className="hidden rounded-lg border border-[var(--portal-line)] bg-[var(--portal-paper)] px-3 py-1.5 text-xs font-semibold text-[var(--portal-navy)] transition group-hover:border-[var(--portal-navy)] sm:block">
                          Open
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {metrics.perProperty.length > 5 ? (
                <Link
                  href={propertiesHref}
                  className="mt-4 inline-flex text-sm font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
                >
                  See all {formatNumber(metrics.propertyCount)} properties
                </Link>
              ) : null}
            </SectionCard>

            <aside className="space-y-5">
              <SectionCard
                title="Agency activity"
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
                  emptyLabel="Agency activity will appear here as it is recorded."
                />
              </SectionCard>

              <SectionCard title="Payments and inspections">
                <dl className="divide-y divide-[var(--portal-line)] text-sm">
                  <div className="flex justify-between gap-4 py-3 first:pt-0">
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
                  <div className="flex justify-between gap-4 py-3 last:pb-0">
                    <dt className="text-[var(--portal-muted)]">
                      Open inspections
                    </dt>
                    <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                      {inspectionsAvailable ? formatNumber(metrics.openInspections) : "Unavailable"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 border-t border-[var(--portal-line)] pt-3 text-xs leading-5 text-[var(--portal-muted)]">
                  Payment records are informational, not a payout or settlement
                  statement.
                </p>
              </SectionCard>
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
