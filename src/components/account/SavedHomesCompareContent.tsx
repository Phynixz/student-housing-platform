import Image from "next/image";
import Link from "next/link";

import type { getStudentDashboardData } from "@/lib/data/student-dashboard";
import { propertyImagePublicUrl } from "@/lib/property-images";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

type SavedHomes = Awaited<ReturnType<typeof getStudentDashboardData>>["savedHomes"];

export default function SavedHomesCompareContent({
  savedHomes,
}: {
  savedHomes: SavedHomes;
}) {
  const homes = savedHomes
    .filter((item) => Boolean(item.properties))
    .slice(0, 4);

  return (
    <div id="compare-homes" className="mt-8 scroll-mt-24">
      <div className="mt-6">
        <h2 className="mt-3 font-serif text-3xl font-medium tracking-tight text-[var(--forest)] sm:text-4xl">
          Compare saved homes
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">
          See rent, locations and room types for your most recently saved homes.
        </p>
        <Link href="/compare" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4">Open your public comparison</Link>
      </div>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-medium text-[var(--forest)]">
          Saved residences ({savedHomes.length})
        </h2>
      </section>

      {homes.length === 0 ? (
        <section className="mt-5 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-14 text-center">
          <h2 className="text-2xl font-bold text-[var(--forest)]">
            No saved homes yet.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
            Save residences that you want to revisit. Comparison selections are
            managed separately from your saved homes.
          </p>
          <Link
            href="/explore"
            className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-bold text-white"
          >
            Explore accommodation
          </Link>
        </section>
      ) : (
        <div className="mt-5 overflow-x-auto pb-4">
          <div
            className="grid min-w-[760px] gap-4"
            style={{
              gridTemplateColumns: `repeat(${homes.length}, minmax(220px, 1fr))`,
            }}
          >
            {homes.map((item) => {
              const property = item.properties!;
              const room = property.room_types[0];
              const cover = property.property_images
                .slice()
                .sort((a, b) => a.sort_order - b.sort_order)[0];

              return (
                <article
                  key={item.property_id}
                  className="overflow-hidden rounded-3xl border border-[var(--border)] bg-white"
                >
                  <div className="relative aspect-[4/3] bg-[var(--forest)]">
                    {cover ? (
                      <Image
                        src={propertyImagePublicUrl(cover.storage_path)}
                        alt={cover.alt_text || `${property.name} accommodation`}
                        fill
                        sizes="320px"
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center px-4 text-center text-sm font-semibold text-white/70">
                        Photo not available
                      </div>
                    )}
                  </div>

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-[var(--forest)]">
                          {property.name}
                        </h2>
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          {property.area}
                        </p>
                      </div>
                      {property.verification_status === "verified" ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                          Verified
                        </span>
                      ) : null}
                    </div>

                    <dl className="mt-5 divide-y divide-[var(--border)] text-sm">
                      <div className="py-3 first:pt-0">
                        <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                          University
                        </dt>
                        <dd className="mt-1 font-semibold text-[var(--forest)]">
                          {property.universities?.name ?? "Not specified"}
                        </dd>
                      </div>

                      <div className="py-3">
                        <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                          Annual rent
                        </dt>
                        <dd className="mt-1 text-lg font-bold text-[var(--forest)]">
                          {room
                            ? currencyFormatter.format(Number(room.annual_rent))
                            : "Not available"}
                        </dd>
                      </div>

                      <div className="py-3">
                        <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                          Room type
                        </dt>
                        <dd className="mt-1 font-semibold capitalize text-[var(--forest)]">
                          {room?.name ?? "Not specified"}
                        </dd>
                      </div>

                      <div className="py-3">
                        <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                          Room availability
                        </dt>
                        <dd className="mt-1 text-sm leading-5 text-[var(--muted)]">
                          View the property to see verified room-by-room capacity.
                        </dd>
                      </div>
                    </dl>

                    <Link
                      href={`/properties/${property.slug}`}
                      className="mt-5 inline-flex w-full justify-center rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                    >
                      View property
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {savedHomes.length > 4 ? (
            <p className="mt-4 text-xs leading-5 text-[var(--muted)]">
              Showing your four most recently saved homes. You currently have{" "}
              {savedHomes.length} saved homes.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
