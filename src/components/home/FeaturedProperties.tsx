import Link from "next/link";
import { connection } from "next/server";

import PropertyCard from "@/components/property/PropertyCard";
import { getPublishedProperties } from "@/lib/data/public-properties";

export default async function FeaturedProperties() {
  await connection();

  let properties;

  try {
    properties = (await getPublishedProperties()).slice(0, 3);
  } catch (error) {
    console.error("Homepage published properties could not load.", error);

    return (
      <section className="bg-[var(--paper)] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div role="alert" className="border-y border-[var(--border)] px-6 py-12">
            <h2 className="font-serif text-2xl text-[var(--forest)] sm:text-3xl">
              Published homes could not load.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
              Refresh the page to try again. No sample availability is shown.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex font-semibold text-[var(--emerald)] underline underline-offset-4"
            >
              Refresh homes
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[var(--paper)] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--landing-orange)]">
              Live marketplace
            </p>
            <h2 className="mt-4 max-w-3xl font-serif text-4xl leading-[1.05] tracking-[-0.03em] text-[var(--forest)] sm:text-5xl">
              Places worth a closer look.
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-[var(--muted)]">
              Explore published homes with rent, room types, facilities and
              availability information in one place.
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-3 text-sm font-bold text-[var(--forest)] underline decoration-[var(--landing-orange)] decoration-2 underline-offset-4"
          >
            Browse all homes
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {properties.length > 0 ? (
          <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {properties.map((property) => (
              <PropertyCard key={property.id} property={property} compact />
            ))}
          </div>
        ) : (
          <div className="mt-10 border-y border-[var(--border)] px-6 py-12 text-center">
            <h3 className="font-serif text-2xl text-[var(--forest)] sm:text-3xl">
              No published homes are available right now.
            </h3>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
              This section uses current published listings. Check back when
              more homes are available.
            </p>
            <Link
              href="/explore"
              className="mt-6 inline-flex rounded-xl bg-[var(--landing-navy)] px-5 py-3 text-sm font-semibold text-white"
            >
              Explore homes
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
