import Link from "next/link";
import { connection } from "next/server";

import PropertyCard from "@/components/property/PropertyCard";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import { getCurrentAccount } from "@/lib/data/account";
import { getPublishedProperties } from "@/lib/data/public-properties";
import { getStudentSavedPropertyIds } from "@/lib/data/student-saved-properties";

export default async function FeaturedProperties() {
  await connection();

  let result;

  try {
    result = await getPublishedProperties(undefined, { allowMissingInventory: true });
  } catch (error) {
    console.error("Homepage published properties could not load.", error);

    return (
      <section className="bg-white py-12 sm:py-14">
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

  if (result.status === "inventory_unavailable") {
    return <InventoryUnavailable retryHref="/" />;
  }
  const properties = result.properties.slice(0, 3);
  const account = await getCurrentAccount();
  let savedPropertyIds = new Set<string>();
  let savedStatusUnavailable = false;

  if (account.profile?.role === "student") {
    try {
      savedPropertyIds = await getStudentSavedPropertyIds();
    } catch (error) {
      console.error("Homepage saved-property status could not load.", error);
      savedStatusUnavailable = true;
    }
  }

  return (
    <section className="bg-[var(--paper)] py-12 sm:py-14">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <h2 className="font-serif text-4xl font-medium tracking-tight text-[var(--ink)] sm:text-5xl">
              Recently listed homes
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Compare required annual costs and see which rooms suit your session.
            </p>
            {savedStatusUnavailable ? (
              <p role="alert" className="mt-3 text-xs leading-5 text-[#8a3519]">
                Saved icons may be out of date. Refresh to check your shortlist.
              </p>
            ) : null}
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-3 text-sm font-bold text-[var(--forest)] underline decoration-[var(--landing-orange)] decoration-2 underline-offset-4"
          >
            View all properties
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {properties.length > 0 ? (
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((property, index) => (
              <PropertyCard
                key={property.id}
                property={property}
                compact
                showSaveButton
                showCompareButton
                initiallySaved={savedPropertyIds.has(property.id)}
                imagePriority={index === 0}
              />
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
