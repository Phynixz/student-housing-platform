import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { ReactNode } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import DataWarning from "@/components/portal/DataWarning";
import OccupancyBar from "@/components/portal/OccupancyBar";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import ReadOnlyNotice from "@/components/portal/ReadOnlyNotice";
import SectionCard from "@/components/portal/SectionCard";
import StatCard from "@/components/portal/StatCard";
import StatusPill from "@/components/portal/StatusPill";
import { submitPropertyForReview } from "@/app/provider/properties/actions";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  buildPropertyMetrics,
  getLandlordWorkspace,
} from "@/lib/data/landlord-portal";
import { getPropertyDetailsSubmissions } from "@/lib/data/property-details";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { propertyImagePublicUrl } from "@/lib/property-images";
import {
  isPubliclyLive,
  publicationStatusMeta,
  verificationStatusMeta,
} from "@/lib/portal-status";

export const metadata: Metadata = {
  title: "Property details",
};

interface PropertyDetailPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    message?: string;
  }>;
}

async function PropertyDetailContent({
  params,
  searchParams,
}: PropertyDetailPageProps) {
  const [{ id }, query, { provider }] = await Promise.all([
    params,
    searchParams,
    requireLandlord(),
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const property = workspace.properties.find((item) => item.id === id);

  if (!property) {
    notFound();
  }

  const detailsResult = await getPropertyDetailsSubmissions(property.id, provider.id);
  const latestDetails =
    detailsResult.status === "available" ? detailsResult.submissions[0] : null;
  const detailsStatus = latestDetails
    ? ({
        draft: { label: "Draft", tone: "neutral" },
        pending_review: { label: "Pending review", tone: "warning" },
        changes_requested: { label: "Changes requested", tone: "warning" },
        approved: { label: "Approved", tone: "positive" },
        rejected: { label: "Rejected", tone: "danger" },
      } as const)[latestDetails.status]
    : null;

  const metrics = buildPropertyMetrics(
    property,
    workspace.payments,
    workspace.inspections,
  );
  const activity = buildActivityEvents(workspace, property.id).slice(0, 8);
  const publication = publicationStatusMeta(property.publication_status);
  const verification = verificationStatusMeta(property.verification_status);
  const live = isPubliclyLive(property);
  const cover = property.property_images[0];
  const rentLabel =
    metrics.totalRooms === 0
      ? "Not set"
      : metrics.rentFrom === metrics.rentTo
        ? `${formatCurrency(metrics.rentFrom)} / year`
        : `${formatCurrency(metrics.rentFrom)} – ${formatCurrency(
            metrics.rentTo,
          )} / year`;

  const facts: Array<{ label: string; value: ReactNode }> = [
    {
      label: "University",
      value: property.universities?.name ?? "Not set",
    },
    { label: "Area", value: property.area },
    {
      label: "Distance",
      value: property.distance_label?.trim() || "Not set",
    },
    {
      label: "Listing status",
      value: <StatusPill label={publication.label} tone={publication.tone} />,
    },
    {
      label: "Verification",
      value: (
        <StatusPill label={verification.label} tone={verification.tone} />
      ),
    },
    {
      label: "Rent range",
      value: <span className="portal-tabular">{rentLabel}</span>,
    },
    {
      label: "Added",
      value: <span className="portal-tabular">{formatDate(property.created_at)}</span>,
    },
    {
      label: "Last updated",
      value: (
        <span className="portal-tabular">
          {formatDateTime(property.updated_at)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/provider/properties"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--portal-muted)] transition hover:text-[var(--portal-navy)]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
        >
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        </svg>
        My Properties
      </Link>

      <PageHeader
        eyebrow={property.universities?.name ?? "Property"}
        title={property.name}
        description={`${property.area} · ${
          property.room_types.length
        } room ${property.room_types.length === 1 ? "type" : "types"} · Read-only operational record`}
        actions={
          <>
            <Link
              href={`/provider/properties/${encodeURIComponent(property.id)}/details`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
            >
              {latestDetails?.status === "pending_review"
                ? "View submission status"
                : latestDetails
                  ? "Edit property information"
                  : "Complete property details"}
            </Link>
            <StatusPill label={publication.label} tone={publication.tone} />
            <StatusPill label={verification.label} tone={verification.tone} />
            {live ? (
              <Link
                href={`/properties/${property.slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)]"
              >
                View public listing
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M7 17 17 7" />
                  <path d="M8 7h9v9" />
                </svg>
              </Link>
            ) : null}
          </>
        }
      />

      <DataWarning warnings={workspace.warnings} />

      {query.message ? (
        <p
          role="status"
          className="rounded-xl border border-[var(--portal-line)] bg-white px-4 py-3 text-sm text-[var(--portal-ink)]"
        >
          {query.message}
        </p>
      ) : null}

      <ReadOnlyNotice>
        Legacy room-type counts are informational and may not represent
        agency-verified physical-room inventory. De Crown Agency controls room
        registration, pricing approval, availability and allocation.
      </ReadOnlyNotice>

      {["draft", "rejected"].includes(property.publication_status) ? (
        <SectionCard
          title="Agency review"
          description="Submit this hostel registration to De Crown Agency. It will remain unpublished until an authorized agency administrator approves it. Property information submissions are reviewed separately."
          bodyClassName="p-5"
        >
          <div className="mt-4 flex flex-wrap gap-3">
            <form action={submitPropertyForReview}>
              <input type="hidden" name="propertyId" value={property.id} />
              <ActionSubmitButton
                pendingText="Submitting…"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
              >
                Submit for agency review
              </ActionSubmitButton>
            </form>
            <Link
              href={`/provider/properties/${property.id}/images`}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--portal-line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)]"
            >
              Manage hostel photos
            </Link>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Property details & amenities"
        description="Share information about the hostel with De Crown Agency. Changes require agency review."
        action={
          <Link
            href={`/provider/properties/${encodeURIComponent(property.id)}/details`}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
          >
            {latestDetails?.status === "pending_review"
              ? "View submission status"
              : latestDetails
                ? "Edit property information"
                : "Complete property details"}
          </Link>
        }
      >
        {detailsResult.status === "unavailable" ? (
          <p role="status" className="text-sm leading-6 text-[var(--portal-amber)]">
            Property detail submissions are not available: the required
            database migration has not been applied or the schema cache has
            not refreshed. Contact De Crown Agency.
          </p>
        ) : latestDetails && detailsStatus ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--portal-ink)]">
                Latest details submission
              </span>
              <StatusPill label={detailsStatus.label} tone={detailsStatus.tone} />
            </div>
            {latestDetails.feedback ? (
              <p className="whitespace-pre-line text-sm leading-6 text-[var(--portal-ink)]">
                <span className="font-semibold">Agency feedback: </span>
                {latestDetails.feedback}
              </p>
            ) : (
              <p className="text-sm leading-6 text-[var(--portal-muted)]">
                {latestDetails.status === "pending_review"
                  ? "De Crown Agency is reviewing your proposed changes."
                  : latestDetails.status === "approved"
                    ? "The latest details were approved by De Crown Agency."
                    : "Open your details to continue your submission."}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm leading-6 text-[var(--portal-muted)]">
            No property details submission yet. Add a description, amenities
            and photos, then save a draft or send it for agency review.
          </p>
        )}

        <div className="mt-5 grid gap-4 border-t border-[var(--portal-line)] pt-4 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-[var(--portal-ink)]">
              Current description
            </h3>
            <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--portal-muted)]">
              {property.description.trim() || "No description provided."}
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--portal-ink)]">
              Current amenities
            </h3>
            <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">
              {property.property_amenities
                .map((item) => item.amenities?.name)
                .filter(Boolean)
                .join(", ") || "No amenities recorded."}
            </p>
          </div>
        </div>
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-sand)]">
          {cover ? (
            <Image
              src={propertyImagePublicUrl(cover.storage_path)}
              alt={cover.alt_text || `${property.name} cover photo`}
              fill
              sizes="(max-width: 1024px) 100vw, 60vw"
              className="object-cover"
              priority
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[linear-gradient(135deg,#e9e1d2,#f7f4ec)]">
              <span className="font-serif text-5xl font-semibold text-[var(--portal-navy)]/30">
                {property.name.slice(0, 1).toUpperCase()}
              </span>
            </div>
          )}
        </div>

        <SectionCard title="Property facts" bodyClassName="p-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                  {fact.label}
                </dt>
                <dd className="mt-1 text-[0.8rem] font-medium leading-5 text-[var(--portal-ink)]">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 border-t border-[var(--portal-line)] pt-4 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
            Operational information is read-only. Property details and
            amenities can be submitted to De Crown Agency for review.
          </p>
        </SectionCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Occupancy"
          value={formatPercent(metrics.occupancyRate)}
          detail={`${formatNumber(metrics.occupiedRooms)} of ${formatNumber(
            metrics.totalRooms,
          )} rooms occupied`}
          emphasis="positive"
        />
        <StatCard
          label="Total rooms"
          value={formatNumber(metrics.totalRooms)}
          detail={`${formatNumber(metrics.roomTypeCount)} room types`}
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
          )} verified ${metrics.verifiedPaymentCount === 1 ? "payment" : "payments"}`}
        />
      </div>

      <SectionCard
        title="Room types"
        description="Legacy aggregate room-type figures only; they are not an authoritative physical-room inventory."
        bodyClassName="p-0"
      >
        {property.room_types.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[var(--portal-muted)]">
            No room types have been added to this listing yet.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <div className="portal-table-wrap">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      <th scope="col" className="px-5 py-3">
                        Room type
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Annual rent
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Capacity
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Total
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
                    {property.room_types.map((room) => {
                      const occupied = Math.max(
                        0,
                        room.total_count - room.available_count,
                      );
                      const rate =
                        room.total_count > 0
                          ? Math.round((occupied / room.total_count) * 100)
                          : 0;

                      return (
                        <tr key={room.id}>
                          <td className="px-5 py-4">
                            <p className="font-semibold text-[var(--portal-ink)]">
                              {room.name}
                            </p>
                            <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                              Updated {formatDate(room.availability_updated_at)}
                            </p>
                          </td>
                          <td className="portal-tabular px-4 py-4 font-medium text-[var(--portal-ink)]">
                            {formatCurrency(room.annual_rent)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-muted)]">
                            {formatNumber(room.capacity)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                            {formatNumber(room.total_count)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                            {formatNumber(occupied)}
                          </td>
                          <td className="portal-tabular px-4 py-4 font-semibold text-[var(--portal-green)]">
                            {formatNumber(room.available_count)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="w-32">
                              <OccupancyBar
                                value={rate}
                                detail={formatPercent(rate)}
                                size="sm"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-[var(--portal-line)] md:hidden">
              {property.room_types.map((room) => {
                const occupied = Math.max(
                  0,
                  room.total_count - room.available_count,
                );
                const rate =
                  room.total_count > 0
                    ? Math.round((occupied / room.total_count) * 100)
                    : 0;

                return (
                  <li key={room.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[var(--portal-ink)]">
                          {room.name}
                        </p>
                        <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                          Capacity {formatNumber(room.capacity)} · Updated{" "}
                          {formatDate(room.availability_updated_at)}
                        </p>
                      </div>
                      <p className="portal-tabular text-sm font-semibold text-[var(--portal-navy)]">
                        {formatCurrency(room.annual_rent)}
                      </p>
                    </div>
                    <div className="mt-3">
                      <OccupancyBar
                        value={rate}
                        detail={`${formatPercent(rate)} · ${formatNumber(
                          occupied,
                        )} of ${formatNumber(room.total_count)}`}
                        size="sm"
                      />
                    </div>
                    <p className="mt-2 text-xs text-[var(--portal-muted)]">
                      <span className="font-semibold text-[var(--portal-green)]">
                        {formatNumber(room.available_count)} available
                      </span>{" "}
                      · {formatNumber(occupied)} occupied
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="Revenue"
          description="Payments recorded against this property."
        >
          <p className="portal-tabular text-3xl font-semibold tracking-tight text-[var(--portal-navy)]">
            {formatCurrency(metrics.verifiedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[var(--portal-muted)]">
            Verified revenue · {formatNumber(metrics.verifiedPaymentCount)}{" "}
            {metrics.verifiedPaymentCount === 1 ? "payment" : "payments"}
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
                Pending payments
              </dt>
              <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.pendingPaymentCount)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
            Verified revenue reflects payments confirmed through the platform.
            It is not a payout statement.
          </p>
        </SectionCard>

        <SectionCard
          title="Inspections"
          description="Inspection requests recorded for this property."
        >
          <dl className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Open
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.openInspections)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Completed
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.completedInspections)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Total
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.totalInspections)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
            Student contact details are limited to the phone number and group
            size shared with the inspection request.
          </p>
        </SectionCard>
      </div>

      <SectionCard
        title="Recent activity for this property"
        description="Derived from inspections, payments, listing decisions and agency assignments."
        action={
          <Link
            href={`/provider/activity?property=${encodeURIComponent(
              property.id,
            )}`}
            className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
          >
            View all activity
          </Link>
        }
      >
        <ActivityFeed
          events={activity}
          showProperty={false}
          emptyLabel="No activity has been recorded for this property yet."
        />
      </SectionCard>

      <ReadOnlyNotice />
    </div>
  );
}

export default function PropertyDetailPage({
  params,
  searchParams,
}: PropertyDetailPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertyDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
