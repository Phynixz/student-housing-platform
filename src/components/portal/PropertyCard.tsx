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
  publicationStatusMeta,
  verificationStatusMeta,
} from "@/lib/portal-status";

interface PropertyCardProps {
  property: LandlordProperty;
  metrics: PropertyMetrics;
  detailsStatus?: PropertyDetailsStatus;
  detailsFeedback?: string | null;
}

const detailsStatusMeta: Record<
  PropertyDetailsStatus,
  { label: string; tone: "neutral" | "positive" | "warning" | "danger" | "info" }
> = {
  draft: { label: "Details draft", tone: "neutral" },
  pending_review: { label: "Details pending", tone: "info" },
  changes_requested: { label: "Changes requested", tone: "warning" },
  approved: { label: "Details approved", tone: "positive" },
  rejected: { label: "Details rejected", tone: "danger" },
};

export default function PropertyCard({
  property,
  metrics,
  detailsStatus,
  detailsFeedback,
}: PropertyCardProps) {
  const cover = property.property_images[0];
  const live = isPubliclyLive(property);
  const publication = publicationStatusMeta(property.publication_status);
  const verification = verificationStatusMeta(property.verification_status);
  const rentLabel =
    metrics.rentFrom === metrics.rentTo
      ? `${formatCurrency(metrics.rentFrom)} / year`
      : `${formatCurrency(metrics.rentFrom)} – ${formatCurrency(
          metrics.rentTo,
        )} / year`;

  return (
    <Link
      href={`/provider/properties/${property.id}`}
      className="group grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-b border-[var(--portal-line)] py-5 outline-none transition-colors hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-[var(--portal-orange)] sm:grid-cols-[128px_minmax(0,1fr)_minmax(150px,0.65fr)] sm:gap-6"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[var(--portal-sand)]">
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
        <div className="mb-2 flex flex-wrap gap-1.5">
          <StatusPill label={publication.label} tone={publication.tone} />
          <StatusPill label={verification.label} tone={verification.tone} />
          <StatusPill
            label={
              detailsStatus
                ? detailsStatusMeta[detailsStatus].label
                : "Details not submitted"
            }
            tone={detailsStatus ? detailsStatusMeta[detailsStatus].tone : "neutral"}
          />
        </div>
        <p className="text-xs font-medium text-[var(--portal-muted)]">
          {property.universities?.name ?? "University not set"} · {property.area}
        </p>
        {detailsFeedback ? (
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-[var(--portal-muted)]">
            Agency feedback: {detailsFeedback}
          </p>
        ) : null}
        <h3 className="mt-1 text-base font-semibold leading-snug text-[var(--portal-navy)] group-hover:underline">
          {property.name}
        </h3>
        <div className="mt-3 max-w-sm">
          <OccupancyBar
            value={metrics.occupancyRate}
            detail={`${formatPercent(metrics.occupancyRate)} · ${formatNumber(
              metrics.occupiedRooms,
            )} of ${formatNumber(metrics.totalRooms)} rooms`}
            size="sm"
          />
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-between gap-4 border-t border-[var(--portal-line)] pt-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-center sm:border-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
            Proposed rent range
          </p>
          <p className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
            {metrics.totalRooms > 0 ? rentLabel : "Not set"}
          </p>
        </div>
        <span className="text-xs font-semibold text-[var(--portal-navy)] group-hover:underline">
          {live ? "View property" : "View & complete details"}
        </span>
      </div>
    </Link>
  );
}
