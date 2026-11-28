import Image from "next/image";
import Link from "next/link";

import OccupancyBar from "@/components/portal/OccupancyBar";
import StatusPill from "@/components/portal/StatusPill";
import type {
  LandlordProperty,
  PropertyMetrics,
} from "@/lib/data/landlord-portal";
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
}

export default function PropertyCard({ property, metrics }: PropertyCardProps) {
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
      className="group flex flex-col overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-card)] transition hover:border-[var(--portal-line-strong)] hover:shadow-[0_18px_40px_-30px_rgb(16_42_86/45%)]"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-[var(--portal-sand)]">
        {cover ? (
          <Image
            src={propertyImagePublicUrl(cover.storage_path)}
            alt={cover.alt_text || `${property.name} cover photo`}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
            className="object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[linear-gradient(135deg,#e9e1d2,#f7f4ec)]">
            <span className="font-serif text-4xl font-semibold text-[var(--portal-navy)]/35">
              {property.name.slice(0, 1).toUpperCase()}
            </span>
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <StatusPill label={publication.label} tone={publication.tone} />
          <StatusPill
            label={verification.label}
            tone={verification.tone}
            className="bg-white/95"
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
          {property.universities?.name ?? "University not set"}
          <span className="mx-1.5 text-[var(--portal-line-strong)]">/</span>
          {property.area}
        </p>
        <h3 className="mt-1.5 text-lg font-semibold leading-snug tracking-tight text-[var(--portal-navy)]">
          {property.name}
        </h3>

        <div className="mt-4">
          <OccupancyBar
            value={metrics.occupancyRate}
            label="Occupancy"
            detail={`${formatPercent(metrics.occupancyRate)} · ${formatNumber(
              metrics.occupiedRooms,
            )} of ${formatNumber(metrics.totalRooms)} rooms`}
          />
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[var(--portal-paper)] px-3 py-3 text-center">
          <div>
            <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
              Total
            </dt>
            <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-navy)]">
              {formatNumber(metrics.totalRooms)}
            </dd>
          </div>
          <div className="border-x border-[var(--portal-line)]">
            <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
              Occupied
            </dt>
            <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-navy)]">
              {formatNumber(metrics.occupiedRooms)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
              Available
            </dt>
            <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-green)]">
              {formatNumber(metrics.availableRooms)}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-[var(--portal-line)] pt-4">
          <div>
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
              Rent range
            </p>
            <p className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
              {metrics.totalRooms > 0 ? rentLabel : "Not set"}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--portal-navy)] transition group-hover:gap-2">
            {live ? "View property" : "View & complete details"}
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
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </span>
        </div>
      </div>
    </Link>
  );
}
