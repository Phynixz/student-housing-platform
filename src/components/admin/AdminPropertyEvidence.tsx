import Image from "next/image";
import Link from "next/link";

import type { AdminPropertyEvidenceRecord } from "@/lib/data/admin";
import { adminPropertyImageUrl } from "@/lib/property-images";

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

export function AdminAmenityGroups({ amenities }: { amenities: { name: string; category: string }[] }) {
  const groups = new Map<string, Set<string>>();
  for (const { name, category } of amenities) {
    const names = groups.get(category) ?? new Set<string>();
    names.add(name);
    groups.set(category, names);
  }

  return (
    <section className="admin-review-evidence-section">
      <h3>Amenities and features</h3>
      {groups.size ? (
        <div className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
          {Array.from(groups)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([category, names]) => (
              <div key={category}>
                <h4 className="text-sm capitalize text-[var(--forest)]">{category.replaceAll("_", " ")}</h4>
                <ul className="mt-1 space-y-0.5 text-sm leading-6 text-[var(--muted)]">
                  {Array.from(names)
                    .sort((a, b) => a.localeCompare(b))
                    .map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                </ul>
              </div>
            ))}
        </div>
      ) : (
        <p className="admin-review-empty">No catalogue amenities recorded.</p>
      )}
    </section>
  );
}

export function AdminEvidencePhotos({
  photos,
  submitted = false,
}: {
  photos: { id: string; src: string; alt: string }[];
  submitted?: boolean;
}) {
  return (
    <section className="admin-review-evidence-section">
      <h3>
        {submitted ? "Photos from this submission" : "Listing photos"}{" "}
        <span className="ml-1 text-sm font-medium text-[var(--muted)]">({photos.length})</span>
      </h3>
      {photos.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map(({ id, src, alt }, index) => (
            <li
              key={id}
              className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--paper)]"
            >
              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
                aria-label={"Open " + alt + " in a new tab"}
              >
                <div className="relative aspect-[4/3]">
                  <Image
                    src={src}
                    alt={alt}
                    fill
                    unoptimized
                    sizes="(min-width: 1100px) 18vw, (min-width: 640px) 28vw, 45vw"
                    className="object-cover"
                  />
                </div>
                <span className="block px-2 py-1.5 text-xs font-semibold text-[var(--forest)]">
                  {!submitted && index === 0 ? "Cover photo" : "Photo " + (index + 1)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="admin-review-empty">
          {submitted ? "No photos included in this submission." : "No listing photos recorded."}
        </p>
      )}
    </section>
  );
}

export default function AdminPropertyEvidence({
  property,
  showPayments,
}: {
  property: AdminPropertyEvidenceRecord;
  showPayments?: boolean;
}) {
  const photos = [...property.property_images]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((photo, index) => ({
      id: photo.id,
      src: adminPropertyImageUrl(photo.storage_path),
      alt: photo.alt_text || property.name + " photo " + (index + 1),
    }));
  const amenities = (property.property_amenities ?? []).flatMap(({ amenities }) =>
    amenities ? [amenities] : [],
  );

  return (
    <div className="min-w-0 space-y-3">
      <nav
        aria-label="Related property records"
        className="flex flex-wrap gap-4 text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
      >
        <Link href={"/admin/operations?propertyId=" + property.id + "#reports"}>Active reports</Link>
        <Link href={"/admin/rooms?propertyId="+property.id}>Room occupancy</Link>
        <Link href={"/admin/bookings?propertyId="+property.id}>Bookings</Link>
        <Link href={"/admin/inspections?propertyId=" + property.id}>Inspections</Link>
        {showPayments && (
          <Link href={"/admin/payments?propertyId=" + property.id + "#room-payments"}>Payment attempts</Link>
        )}
      </nav>
      <section className="admin-review-evidence-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3>Property and location</h3>
          <Link
            href={"/admin/reviews?queue=property-details&propertyId=" + encodeURIComponent(property.id)}
            className="text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
          >
            View detail submissions
          </Link>
        </div>
        <Link
          href={"/admin/properties?property=" + encodeURIComponent(property.id)}
          className="mt-2 inline-block text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
        >
          Open property and edit description
        </Link>
        <dl className="admin-review-definition">
          <div>
            <dt>Area</dt>
            <dd>{property.area}</dd>
          </div>
          <div>
            <dt>Institution</dt>
            <dd>{property.universities?.name ?? "Institution unavailable"}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>
              {property.providers ? (
                <Link
                  className="font-semibold text-[var(--emerald)] underline underline-offset-4"
                  href={"/admin/landlords?id=" + encodeURIComponent(property.providers.id)}
                >
                  {property.providers.display_name ?? "Unnamed provider"}
                </Link>
              ) : (
                "Unnamed provider"
              )}
            </dd>
            {property.providers ? (
              <dd className="capitalize text-[var(--muted)]">
                {property.providers.provider_type.replaceAll("_", " ")}
              </dd>
            ) : null}
          </div>
          <div>
            <dt>Location note</dt>
            <dd>{property.distance_label || "None supplied"}</dd>
          </div>
        </dl>
        <h4 className="mt-4 text-sm text-[var(--forest)]">Description</h4>
        <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--muted)]">
          {property.description || "No description supplied."}
        </p>
      </section>

      <AdminEvidencePhotos photos={photos} />
      <AdminAmenityGroups amenities={amenities} />

      <section className="admin-review-evidence-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3>Room types and costs</h3>
          <Link
            href={"/admin/inventory?propertyId=" + encodeURIComponent(property.id) + "#rooms"}
            className="text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
          >
            Open physical inventory
          </Link>
        </div>
        {property.room_types.length ? (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {property.room_types.map((room) => (
              <li key={room.id} className="py-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                  <strong>{room.name ?? "Room type"}</strong>
                  <span className="tabular-nums text-[var(--muted)]">
                    {room.annual_rent == null
                      ? "Rent unavailable"
                      : naira.format(room.annual_rent) + " / year"}
                  </span>
                </div>
                {room.property_fees?.length ? (
                  <ul className="mt-1 space-y-0.5 text-xs leading-5 text-[var(--muted)]">
                    {room.property_fees.map((fee) => (
                      <li key={fee.id} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {fee.label}
                          {fee.required ? " (required)" : " (optional)"}
                        </span>
                        <span>{naira.format(fee.amount)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-[var(--muted)]">No additional fees recorded.</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-amber-900">
            This property has no room type and will not appear on the public site until one has been approved.
          </p>
        )}
      </section>
    </div>
  );
}
