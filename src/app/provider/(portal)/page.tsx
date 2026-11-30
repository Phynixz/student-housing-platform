import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import ReadOnlyNotice from "@/components/portal/ReadOnlyNotice";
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
import {
  getLatestPropertyDetailsStatuses,
  type PropertyDetailsStatus,
} from "@/lib/data/property-details";
import { formatCurrency, formatNumber } from "@/lib/format";
import { publicationStatusMeta } from "@/lib/portal-status";
import { propertyImagePublicUrl } from "@/lib/property-images";

export const metadata: Metadata = {
  title: "Dashboard",
};

const reviewStatusMeta: Record<
  PropertyDetailsStatus,
  { label: string; tone: "neutral" | "positive" | "warning" | "danger" | "info" }
> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_review: { label: "Pending review", tone: "info" },
  changes_requested: { label: "Changes requested", tone: "warning" },
  approved: { label: "Details approved", tone: "positive" },
  rejected: { label: "Details rejected", tone: "danger" },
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
    <div className="space-y-8">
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
      {detailStatusesResult.status === "unavailable" ? (
        <p
          role="status"
          className="border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Agency review status is unavailable until property-detail submissions
          are configured. Your existing property data has not changed.
        </p>
      ) : null}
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
          <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(260px,0.7fr)]">
            <section aria-labelledby="portfolio-title">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--portal-line)] pb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--portal-orange)]">
                    Your properties
                  </p>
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
                                  ? reviewStatusMeta[detailsReview.status].label
                                  : "Details not submitted"
                              }
                              tone={
                                detailsReview
                                  ? reviewStatusMeta[detailsReview.status].tone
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
                          Open dossier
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

            <aside className="space-y-8">
              <section aria-labelledby="activity-title">
                <div className="border-b border-[var(--portal-line)] pb-3">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--portal-orange)]">
                    Latest updates
                  </p>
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

              <section aria-labelledby="accounting-title">
                <div className="border-b border-[var(--portal-line)] pb-3">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--portal-orange)]">
                    Platform records
                  </p>
                  <h2
                    id="accounting-title"
                    className="mt-1 font-serif text-xl font-semibold text-[var(--portal-navy)]"
                  >
                    Payment summary
                  </h2>
                </div>
                <dl className="divide-y divide-[var(--portal-line)] text-sm">
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Verified payments
                    </dt>
                    <dd className="portal-tabular text-right font-semibold text-[var(--portal-ink)]">
                      {formatCurrency(metrics.verifiedRevenue)}
                      <span className="mt-0.5 block text-xs font-normal text-[var(--portal-muted)]">
                        {formatNumber(metrics.verifiedPaymentCount)} recorded
                      </span>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Pending payments
                    </dt>
                    <dd className="portal-tabular text-right font-semibold text-[var(--portal-ink)]">
                      {formatCurrency(metrics.pendingRevenue)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[var(--portal-muted)]">
                      Open inspections
                    </dt>
                    <dd className="portal-tabular font-semibold text-[var(--portal-ink)]">
                      {formatNumber(metrics.openInspections)}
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
