import Image from "next/image";
import Link from "next/link";
import { io } from "next/cache";
import type { ReactNode } from "react";

import {
  ComparePropertyButton,
} from "@/components/property/PropertyComparisonControls";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import type { StudentProperty } from "@/types/property";
import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";

interface PropertyCardProps {
  property: StudentProperty;
  compact?: boolean;
  showSaveButton?: boolean;
  showCompareButton?: boolean;
  initiallySaved?: boolean;
  primaryAction?: ReactNode;
  imagePriority?: boolean;
  horizontal?: boolean;
  annualCost?: number;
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
  showCompareButton = false,
  initiallySaved = false,
  primaryAction,
  imagePriority = false,
  horizontal = false,
  annualCost,
}: PropertyCardProps) {
  await io();

  const coverImage = property.images[0] ?? null;
  const hasMultipleRoomTypes = property.roomTypes.length > 1;
  const requiredTotal = annualCost ?? Math.min(
    ...property.roomTypes.map((room) => getAnnualAccommodationCost(room).total),
  );
  const visibleFacilities = compact
    ? property.facilities.slice(0, 2)
    : horizontal
      ? property.facilities.slice(0, 4)
      : property.facilities;
  const inventoryLabel =
    property.totalRooms === 0
      ? "No verified room inventory"
      : "View rooms to check availability";

  return (
    <article
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-[0_6px_16px_-14px_#102a5655] ${
        horizontal ? "md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : ""
      }`}
    >
      <div
        className={`group relative flex items-end overflow-hidden bg-[#f1e9dc] ${
          horizontal ? "min-h-56" : "aspect-[8/5]"
        }`}
      >
        <Link
          href={`/properties/${property.slug}`}
          aria-label={`View ${property.name}`}
          className="absolute inset-0"
        >
          {coverImage ? (
            <Image
              src={coverImage.url}
              alt={coverImage.altText || `${property.name} accommodation`}
              fill
              loading={imagePriority ? "eager" : undefined}
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-xs font-semibold text-[var(--muted)]">Photos unavailable</span>
          )}
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#102a56]/35 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100"
          />
        </Link>
        {showSaveButton || showCompareButton ? (
          <div className="absolute right-3 top-3 z-20 flex items-start gap-2">
            {showCompareButton ? (
              <ComparePropertyButton property={property} />
            ) : null}
            {showSaveButton ? (
              <SavePropertyButton
                propertyId={property.id}
                propertySlug={property.slug}
                propertyName={property.name}
                initiallySaved={initiallySaved}
                variant="light"
                presentation="icon"
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div>
          <p className="text-xs text-[var(--muted)]">
            <span className="font-semibold text-[var(--forest)]">{property.university}</span>
            <span aria-hidden="true" className="px-1.5">·</span>
            <span>{property.area}</span>
          </p>
          <h3 className="mt-2 break-words font-serif text-2xl font-medium leading-snug text-[var(--forest)]">
            <Link
              href={`/properties/${property.slug}`}
              className="transition-colors hover:text-[#e8622c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
            >
              {property.name}
            </Link>
          </h3>
          {property.distanceFromCampus !== "Distance not provided" ? (
            <p className="mt-2 text-xs text-[var(--muted)]">
              {property.distanceFromCampus}
            </p>
          ) : null}
        </div>

        {property.facilities.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label="Property facilities">
            {visibleFacilities.map((facility) => (
              <li
                key={facility}
                className="rounded-md bg-[var(--cream)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)]"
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

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--border)] pt-4">
          <div>
            <p className="text-xs text-[var(--muted)]">
              {property.roomTypes.some(room => room.feeUnavailable) ? "Annual subtotal before service fee" : hasMultipleRoomTypes ? "Required annual cost from" : "Required annual cost"}
            </p>
            <p className="mt-1 font-serif text-lg font-semibold tabular-nums text-[var(--forest)]">
              {Number.isFinite(requiredTotal) ? currencyFormatter.format(requiredTotal) : "Unavailable"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="max-w-36 text-right text-[11px] font-medium text-[var(--muted)]">
              {inventoryLabel}
            </span>
            <Link
              href={`/properties/${property.slug}`}
              className="min-h-9 text-sm font-bold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              View residence <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {primaryAction ? (
            <>
              <Link
                href={`/properties/${property.slug}`}
                className="inline-flex min-h-10 items-center text-sm font-semibold text-[var(--emerald)] underline-offset-4 transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                View property
              </Link>
              <div className="flex flex-wrap items-center gap-3">
                {primaryAction}
              </div>
            </>
          ) : (
            <>
              {!compact ? (
                <Link
                  href={`/properties/${property.slug}`}
                  className="inline-flex min-h-10 items-center rounded-md border border-[#102a56] bg-[#102a56] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
                >
                  View details
                </Link>
              ) : null}
            </>
          )}
        </div>

        {!compact ? (
          <p className="text-xs leading-5 text-[var(--muted)]">
            Room capacity is confirmed for your session on the property page.
          </p>
        ) : null}
      </div>
    </article>
  );
}
