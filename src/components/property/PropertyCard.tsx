import Image from "next/image";
import Link from "next/link";
import { io } from "next/cache";
import type { ReactNode } from "react";

import SavePropertyButton from "@/components/property/SavePropertyButton";
import type { StudentProperty } from "@/types/property";

interface PropertyCardProps {
  property: StudentProperty;
  compact?: boolean;
  showSaveButton?: boolean;
  initiallySaved?: boolean;
  primaryAction?: ReactNode;
  imagePriority?: boolean;
  horizontal?: boolean;
}

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export default async function PropertyCard({
  property,
  compact = false,
  showSaveButton = false,
  initiallySaved = false,
  primaryAction,
  imagePriority = false,
  horizontal = false,
}: PropertyCardProps) {
  await io();

  const coverImage = property.images[0] ?? null;
  const hasMultipleRoomTypes = property.roomTypes.length > 1;
  const visibleFacilities = compact
    ? property.facilities.slice(0, 2)
    : horizontal
      ? property.facilities.slice(0, 4)
      : property.facilities;
  const inventoryLabel =
    property.totalRooms === 0
      ? "No verified room inventory"
      : "Choose a session to check availability";

  return (
    <article className={`overflow-hidden border border-[var(--border)] bg-white ${horizontal ? "grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : ""}`}>
      <Link href={`/properties/${property.slug}`} aria-label={`View ${property.name}`} className="relative flex min-h-56 items-end overflow-hidden bg-[#102a56] p-5">
        {coverImage ? (
          <Image
            src={coverImage.url}
            alt={coverImage.altText || `${property.name} accommodation`}
            fill
            loading={imagePriority ? "eager" : undefined}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-black/5" />

        <span className="absolute left-5 top-5 z-10 border border-white/60 bg-white/95 px-3 py-1 text-xs font-bold text-[#102a56]">
          {property.verified ? "Verified listing" : "Listing"}
        </span>

        <div className="relative z-10">
          <p className="text-sm font-medium text-white/80">
            {property.area} · {property.university}
          </p>
          <h3 className="mt-1 font-serif text-2xl font-medium text-white">
            {property.name}
          </h3>
        </div>
      </Link>

      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
              {hasMultipleRoomTypes ? "Room types from" : "Annual rent"}
            </p>
            <p className="mt-1 font-serif text-2xl font-medium text-[var(--forest)]">
              {currencyFormatter.format(property.annualRent)}
            </p>
          </div>

          <div className="text-right">
            <span className="inline-flex border border-slate-200 bg-[#f8f6f1] px-2.5 py-1 text-[11px] font-semibold text-[#102a56]">
              {inventoryLabel}
            </span>
            <p className="mt-1.5 max-w-48 text-[11px] leading-4 text-[var(--muted)]">
              Room capacity is confirmed for your session on the property page.
            </p>
          </div>
        </div>

        {compact ? (
          <p className="mt-3 text-sm font-medium text-[var(--muted)]">
            {property.roomType}
          </p>
        ) : (
          <p className="mt-3 border-l-2 border-[#e8622c] pl-3 text-xs leading-5 text-[var(--muted)]">
            Availability is checked against verified physical rooms after you
            choose an academic session.
          </p>
        )}

        {!compact && property.distanceFromCampus !== "Distance not provided" ? (
          <p className="mt-3 text-xs font-medium text-[var(--muted)]">
            {property.distanceFromCampus}
          </p>
        ) : null}

        {!compact && hasMultipleRoomTypes ? (
          <ul className="mt-4 space-y-2" aria-label="Room types and rents">
            {property.roomTypes.map((room) => (
              <li
                key={room.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="font-semibold capitalize text-[var(--ink)]">
                  {room.name}
                </span>
                <span className="text-[var(--muted)]">
                  {currencyFormatter.format(room.annualRent)} / year
                </span>
              </li>
            ))}
          </ul>
        ) : !compact ? (
          <p className="mt-4 text-sm font-semibold capitalize text-[var(--ink)]">
            {property.roomType}
          </p>
        ) : null}

        {property.facilities.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Property facilities">
            {visibleFacilities.map((facility) => (
              <li
                key={facility}
                className="rounded-full bg-[var(--cream)] px-3 py-1.5 text-xs font-medium text-[var(--muted)]"
              >
                {facility}
              </li>
            ))}
            {(compact || horizontal) && property.facilities.length > visibleFacilities.length ? (
              <li className="self-center text-xs font-medium text-[var(--muted)]">
                +{property.facilities.length - visibleFacilities.length} more
              </li>
            ) : null}
          </ul>
        ) : !compact ? (
          <p className="mt-4 text-xs text-[var(--muted)]">
            Facilities have not been added yet.
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          {primaryAction ? (
            <>
              <Link
                href={`/properties/${property.slug}`}
                className="inline-flex min-h-11 items-center rounded-xl px-2 py-2 text-sm font-semibold text-[var(--emerald)] underline-offset-4 transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                View property
              </Link>
              <div className="flex flex-wrap items-center gap-3">
                {primaryAction}
                {showSaveButton ? (
                  <SavePropertyButton
                    propertyId={property.id}
                    propertySlug={property.slug}
                    propertyName={property.name}
                    initiallySaved={initiallySaved}
                    variant="light"
                  />
                ) : null}
              </div>
            </>
          ) : (
            <>
              <Link
                href={`/properties/${property.slug}`}
                className="inline-flex min-h-11 items-center border border-[#102a56] bg-[#102a56] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
              >
                View details
              </Link>

              {showSaveButton ? (
                <SavePropertyButton
                  propertyId={property.id}
                  propertySlug={property.slug}
                  propertyName={property.name}
                  initiallySaved={initiallySaved}
                  variant="light"
                />
              ) : null}
            </>
          )}
        </div>

        {!compact ? (
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            Approved through the platform review workflow.
          </p>
        ) : null}
      </div>
    </article>
  );
}
