import Link from "next/link";

import ExploreFilters from "@/components/explore/ExploreFilters";
import PropertyCard from "@/components/property/PropertyCard";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import { getCurrentAccount } from "@/lib/data/account";
import { getPublishedProperties } from "@/lib/data/public-properties";
import { getStudentSavedPropertyIds } from "@/lib/data/student-saved-properties";
import { getUniversities } from "@/lib/data/universities";

interface ExploreContentProps {
  searchParams: Promise<{
    university?: string;
    area?: string;
    location?: string;
    budget?: string;
    roomType?: string;
    sort?: string;
  }>;
}

export default async function ExploreContent({
  searchParams,
}: ExploreContentProps) {
  const [params, propertyResult, universities, account] = await Promise.all([
    searchParams,
    getPublishedProperties(),
    getUniversities(),
    getCurrentAccount(),
  ]);

  if (propertyResult.status === "inventory_unavailable") {
    return <InventoryUnavailable retryHref="/explore" />;
  }
  const properties = propertyResult.properties;

  const canSaveProperties =
    !account.user || account.profile?.role === "student";
  let savedPropertyIds = new Set<string>();

  if (account.profile?.role === "student") {
    try {
      savedPropertyIds = await getStudentSavedPropertyIds();
    } catch {
      // Keep public browsing available if saved-home data is temporarily unavailable.
    }
  }

  const legacyLocation = params.location?.trim() ?? "";
  const university = params.university?.trim() ?? "";
  const area = params.area?.trim() ?? "";
  const budget = params.budget ?? "";
  const roomType = params.roomType ?? "";
  const sort = ["rent-low", "rent-high", "availability"].includes(
    params.sort ?? "",
  )
    ? params.sort!
    : "recent";

  const normalizedUniversity = university.toLowerCase();
  const normalizedArea = area.toLowerCase();
  const normalizedLegacyLocation = legacyLocation.toLowerCase();
  const hasStructuredUniversity = normalizedUniversity.length > 0;
  const maximumBudget = Number(budget) || Number.POSITIVE_INFINITY;

  const filteredProperties = properties.filter((property) => {
    const matchesUniversity =
      !hasStructuredUniversity ||
      property.university.toLowerCase() === normalizedUniversity;

    const matchesSearch =
      normalizedLegacyLocation.length === 0 ||
      property.university.toLowerCase().includes(normalizedLegacyLocation) ||
      property.area.toLowerCase().includes(normalizedLegacyLocation) ||
      property.name.toLowerCase().includes(normalizedLegacyLocation);

    const matchesArea =
      normalizedArea.length === 0 ||
      property.area.toLowerCase().includes(normalizedArea);

    const matchesBudget = property.annualRent <= maximumBudget;

    const normalizedRoomType = roomType.toLowerCase();
    const matchesRoomType =
      normalizedRoomType.length === 0 ||
      property.roomTypes.some((room) =>
        room.name.toLowerCase().includes(normalizedRoomType),
      );

    return matchesUniversity && matchesSearch && matchesArea && matchesBudget && matchesRoomType;
  });

  const sortedProperties = [...filteredProperties];

  if (sort === "rent-low") {
    sortedProperties.sort((a, b) => a.annualRent - b.annualRent);
  } else if (sort === "rent-high") {
    sortedProperties.sort((a, b) => b.annualRent - a.annualRent);
  } else if (sort === "availability") {
    sortedProperties.sort(
      (a, b) =>
        b.availableRooms - a.availableRooms ||
        a.annualRent - b.annualRent,
    );
  }

  const roomTypes = Array.from(
    new Set(
      properties.flatMap((property) =>
        property.roomTypes.map((room) => room.name.trim()),
      ),
    ),
  )
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  const filters = {
    universities,
    roomTypes,
    university,
    area,
    budget,
    roomType,
    sort,
    location: legacyLocation,
  };

  return (
    <section className="bg-[#f7f4ec] py-8 lg:py-11">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <header className="border-b border-[#e2dccf] pb-6">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
            Published homes
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl font-medium tracking-tight text-[#102a56] sm:text-4xl">
                Explore residences
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Compare location, facilities and annual rent. Open a residence
                to choose an academic session and view verified physical rooms.
              </p>
            </div>
            <p className="text-xs font-medium text-slate-500">
              {sortedProperties.length} of {properties.length} published{" "}
              {properties.length === 1 ? "residence" : "residences"}
            </p>
          </div>
        </header>

        <div className="pt-6 lg:hidden">
          <details className="border-y border-[#e2dccf] bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-[#102a56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] [&::-webkit-details-marker]:hidden">
              Refine your search
              <span aria-hidden="true" className="text-[#c94e1d]">+</span>
            </summary>
            <div className="border-t border-[#e2dccf] p-4">
              <ExploreFilters {...filters} />
            </div>
          </details>
        </div>

        <div className="grid items-start gap-8 pt-6 lg:grid-cols-[minmax(0,16rem)_1fr] lg:gap-10">
          <aside className="sticky top-24 hidden lg:block" aria-label="Accommodation filters">
            <ExploreFilters {...filters} />
          </aside>
          <div>
            <p className="mb-4 border-b border-[#e2dccf] pb-3 text-xs text-slate-500">
              Session-specific room capacity is confirmed on each property page.
            </p>
          {sortedProperties.length > 0 ? (
            <div className="grid gap-5">
              {sortedProperties.map((property, index) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  horizontal
                  showSaveButton={canSaveProperties}
                  initiallySaved={savedPropertyIds.has(property.id)}
                  imagePriority={index === 0}
                />
              ))}
            </div>
          ) : (
            <div className="border-y border-dashed border-[var(--border)] bg-white/70 px-6 py-16 text-center">
              <h2 className="font-serif text-2xl font-medium text-[var(--forest)]">
                No approved homes match those filters yet.
              </h2>

              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
                Try widening your budget, changing the room type, or searching
                a broader location.
              </p>

              <Link
                href="/explore"
                className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
              >
                Clear filters
              </Link>
            </div>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}
