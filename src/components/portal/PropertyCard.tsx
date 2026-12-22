import Image from "next/image";
import Link from "next/link";

import OccupancyBar from "@/components/portal/OccupancyBar";
import StatusPill from "@/components/portal/StatusPill";
import type {
  LandlordProperty,
  PropertyMetrics,
} from "@/lib/data/landlord-portal";
import type { PropertyDetailsStatus } from "@/lib/data/property-details";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { propertyImagePublicUrl } from "@/lib/property-images";
import {
  isPubliclyLive,
} from "@/lib/portal-status";
import { detailsReviewMeta, getPropertyNextAction, landlordListingStatus } from "@/lib/provider/listing-progress";

interface PropertyCardProps {
  property: LandlordProperty;
  metrics: PropertyMetrics;
  detailsStatus: PropertyDetailsStatus | null | undefined;
  detailsFeedback?: string | null;
  photoPublicationPending?: boolean;
}

export default function PropertyCard({
  property,
  metrics,
  detailsStatus,
  detailsFeedback,
  photoPublicationPending,
}: PropertyCardProps) {
  const cover = property.property_images[0];
  const publication = landlordListingStatus(property.publication_status, property.verification_status, property.room_types.length);
  const base = "/provider/properties/" + encodeURIComponent(property.id);
  const next = getPropertyNextAction(property, detailsStatus, photoPublicationPending);
  const rentLabel =
    metrics.rentFrom === metrics.rentTo
      ? `${formatCurrency(metrics.rentFrom)} / year`
      : `${formatCurrency(metrics.rentFrom)} – ${formatCurrency(
          metrics.rentTo,
        )} / year`;

  return (
    <article
      className="portal-card-hover grid grid-cols-[84px_minmax(0,1fr)] gap-4 rounded-2xl border border-[var(--portal-line)] bg-white p-4 sm:grid-cols-[120px_minmax(0,1fr)_minmax(150px,0.55fr)] sm:gap-5 sm:p-5"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--portal-sand)]">
        {cover ? (
          <Image
            src={propertyImagePublicUrl(cover.storage_path)}
            alt={cover.alt_text || `${property.name} cover photo`}
            fill
            sizes="128px"
            className="object-cover"
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="font-serif text-3xl font-semibold text-[var(--portal-navy)]/40">
              {property.name.slice(0, 1).toUpperCase()}
            </span>
          </div>
        )}
      </div>

      <div className="min-w-0 self-center">
        <h3 className="break-words font-serif text-lg font-semibold leading-snug text-[var(--portal-navy)]">
          <Link href={base} className="underline-offset-4 hover:underline">{property.name}</Link>
        </h3>
        <p className="mt-0.5 text-xs font-medium text-[var(--portal-muted)]">
          {property.universities?.name ?? "University not set"} · {property.area}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <StatusPill label={publication.label} tone={publication.tone} />
          <StatusPill
            label={
              detailsStatus
                ? detailsReviewMeta[detailsStatus].label
                : detailsStatus === null ? "Details not submitted" : "Details status unavailable"
            }
            tone={detailsStatus ? detailsReviewMeta[detailsStatus].tone : "neutral"}
          />
        </div>
        {detailsFeedback ? (
          <p className="mt-2.5 line-clamp-2 border-l-2 border-[var(--portal-amber)] pl-2.5 text-xs leading-5 text-[var(--portal-ink)]">
            <span className="font-semibold">Agency feedback:</span> {detailsFeedback}
          </p>
        ) : null}
        {isPubliclyLive(property) ? <div className="mt-3 max-w-sm">
          <OccupancyBar
            value={metrics.occupancyRate}
            detail={`${formatPercent(metrics.occupancyRate)} · ${formatNumber(
              metrics.occupiedRooms,
            )} of ${formatNumber(metrics.totalRooms)} rooms`}
            size="sm"
          />
        </div> : null}
      </div>

      <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--portal-line)] pt-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-center sm:border-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
            Recorded annual rent
          </p>
          <p className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
            {metrics.roomTypeCount > 0 ? rentLabel : "Not set"}
          </p>
        </div>
        <Link className="landlord-link" href={base+"/rooms"}>View rooms →</Link>
        <Link
          href={next?.href ?? base}
          className={`inline-flex min-h-10 items-center justify-center rounded-xl px-3.5 text-xs font-semibold transition ${
            next
              ? "bg-[var(--portal-navy)] text-white hover:bg-[var(--portal-blue)]"
              : "border border-[var(--portal-line)] bg-[var(--portal-paper)] text-[var(--portal-navy)] hover:border-[var(--portal-line-strong)]"
          }`}
        >
          {next?.label ?? "Manage property"}
        </Link>
      </div>
    </article>
  );
}
