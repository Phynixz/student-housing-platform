import Link from "next/link";

import ExploreFilters from "@/components/explore/ExploreFilters";
import PropertyCard from "@/components/property/PropertyCard";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import { getCurrentAccount } from "@/lib/data/account";
import { getPublishedProperties } from "@/lib/data/public-properties";
import { getStudentSavedPropertyIds } from "@/lib/data/student-saved-properties";
import { getUniversities } from "@/lib/data/universities";
import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";

interface ExploreContentProps {
  searchParams: Promise<{
    university?: string;
    area?: string;
    location?: string;
    budget?: string;
    roomType?: string;
    facility?: string | string[];
    sort?: string;
  }>;
}

function facilityNames(values: string[]) {
  const names = new Map<string, string>();
  for (const value of values) {
    const label = value.trim();
    const key = label.toLocaleLowerCase();
    if (key && !names.has(key)) names.set(key, label);
  }
  return names;
}

export default async function ExploreContent({ searchParams }: ExploreContentProps) {
  const [params, propertyResult, universities, account] = await Promise.all([
    searchParams,
    getPublishedProperties(undefined, { allowMissingInventory: true }),
    getUniversities().catch(() => []),
    getCurrentAccount(),
  ]);
  const location = params.location?.trim() ?? "";
  const university = params.university?.trim() ?? "";
  const area = params.area?.trim() ?? "";
  const budget = Number(params.budget) > 0 && Number.isFinite(Number(params.budget)) ? String(Number(params.budget)) : "";
  const roomType = params.roomType?.trim() ?? "";
  const selectedFacilities = facilityNames(Array.isArray(params.facility) ? params.facility : [params.facility ?? ""]);
  const sort = ["rent-low", "rent-high", "availability"].includes(params.sort ?? "") ? params.sort! : "recent";
  const activeFilters = { location, university, area, budget, roomType, sort: sort === "recent" ? "" : sort };
  const query = new URLSearchParams(Object.entries(activeFilters).filter(([, value]) => value));
  for (const facility of selectedFacilities.values()) query.append("facility", facility);
  if (propertyResult.status === "inventory_unavailable") {
    return <InventoryUnavailable retryHref={query.size ? `/explore?${query}` : "/explore"} />;
  }

  const properties = propertyResult.properties;
  const propertiesWithFacilities = properties.map((property) => ({
    property,
    facilities: facilityNames([...(property.facilities ?? []), ...(property.utilities ?? [])]),
  }));
  const canSortInventory = !properties.some((property) => property.inventoryUnavailable);
  const isStudent = account.profile?.role === "student";
  const saved = isStudent ? await getStudentSavedPropertyIds().catch(() => null) : new Set<string>();
  const search = location.toLocaleLowerCase();
  const requestedUniversity = university.toLocaleLowerCase();
  const requestedArea = area.toLocaleLowerCase();
  const requestedRoom = roomType.toLocaleLowerCase();
  const requestedFacilities = [...selectedFacilities.keys()];
  const maximum = budget ? Number(budget) : Number.POSITIVE_INFINITY;

  const results = propertiesWithFacilities.flatMap(({ property, facilities }) => {
    const matchesUniversity = !requestedUniversity || property.university.toLocaleLowerCase() === requestedUniversity;
    const matchesArea = !requestedArea || property.area.toLocaleLowerCase().includes(requestedArea);
    const matchesLocation = !search || [property.name, property.university, property.area].some((value) => value.toLocaleLowerCase().includes(search));
    const matchesFacilities = requestedFacilities.every((facility) => facilities.has(facility));
    if (!matchesUniversity || !matchesArea || !matchesLocation || !matchesFacilities) return [];

    const roomCosts = property.roomTypes
      .filter((room) => !requestedRoom || room.name.toLocaleLowerCase().includes(requestedRoom))
      .map((room) => getAnnualAccommodationCost(room).total)
      .filter((total) => total <= maximum);
    if (roomCosts.length === 0) return [];
    return [{ property, annualCost: Math.min(...roomCosts) }];
  });

  if (sort === "rent-low") results.sort((a, b) => a.annualCost - b.annualCost);
  if (sort === "rent-high") results.sort((a, b) => b.annualCost - a.annualCost);
  if (sort === "availability" && canSortInventory) {
    results.sort((a, b) => b.property.totalRooms - a.property.totalRooms || a.annualCost - b.annualCost);
  }

  const roomTypes = Array.from(new Set(properties.flatMap((property) => property.roomTypes.map((room) => room.name.trim()))));
  const facilityOptions = facilityNames([
    ...propertiesWithFacilities.flatMap(({ facilities }) => [...facilities.values()]),
    ...selectedFacilities.values(),
  ]);
  const facilities = [...facilityOptions]
    .map(([key, label]) => ({ label, selected: selectedFacilities.has(key) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const chips = [
    { key: "location", label: location },
    { key: "university", label: university },
    { key: "area", label: area },
    { key: "roomType", label: roomType },
    ...Array.from(selectedFacilities.values(), (label) => ({ key: "facility", label })),
    { key: "budget", label: budget ? `Up to ₦${Number(budget).toLocaleString("en-NG")}` : "" },
  ].filter(({ label }) => label);

  return (
    <div className="dc-journey">
      <header className="border-b border-[var(--dc-line)] bg-[var(--dc-mist)]">
        <div className="dc-wrap flex flex-wrap items-end justify-between gap-3 py-7 sm:py-10">
          <div>
            <h1 className="dc-display text-4xl text-[var(--ink)] sm:text-6xl">Explore student homes</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)] sm:text-base">Search by campus, annual cost or the facilities you need.</p>
          </div>
          <Link href="/compare" className="dc-button-outline">Compare homes</Link>
        </div>
      </header>
      <div className="dc-wrap grid items-start gap-5 py-6 sm:py-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 xl:gap-7">
        <aside aria-label="Property search filters">
          <ExploreFilters key={query.toString()} {...{ universities, roomTypes, university, area, budget, roomType, location, canSortInventory, facilities }} sort={sort === "availability" && !canSortInventory ? "recent" : sort} />
        </aside>
        <section aria-labelledby="property-results" className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="property-results" className="font-serif text-2xl text-[var(--ink)] sm:text-3xl">
              {results.length} of {properties.length} published {properties.length === 1 ? "residence" : "residences"}
            </h2>
            {saved && saved.size > 0 ? <Link href="/account/compare" className="min-h-10 text-sm font-bold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4">Saved homes ({saved.size})</Link> : null}
          </div>
          {chips.length > 0 ? (
            <nav aria-label="Applied filters" className="mt-3 flex flex-wrap gap-2">
              {chips.map(({ key, label }) => {
                const next = new URLSearchParams(query);
                if (key === "facility") next.delete(key, label);
                else next.delete(key);
                return <Link key={`${key}-${label}`} href={next.size ? `/explore?${next}` : "/explore"} aria-label={`Remove ${label} filter`} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-white px-3 text-xs font-semibold text-[var(--ink)] hover:border-[var(--ink)]">{label}<span aria-hidden="true">×</span></Link>;
              })}
            </nav>
          ) : null}
          {saved === null ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Saved homes could not load. Refresh to try again.</p> : null}
          {!canSortInventory ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Room availability is temporarily unavailable. You can still compare costs and listing details.</p> : null}
          {results.length ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
              {results.map(({ property, annualCost }, index) => (
                <PropertyCard key={property.id} property={property} annualCost={annualCost} compact showSaveButton showCompareButton initiallySaved={saved?.has(property.id)} imagePriority={index === 0} />
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-[var(--border)] bg-white px-5 py-11 text-center">
              <h3 className="font-serif text-2xl text-[var(--ink)]">{chips.length ? "No homes match these filters" : "No homes are published yet"}</h3>
              {chips.length ? <Link href="/explore" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[var(--ink)] px-5 text-sm font-bold text-white">Clear filters</Link> : <p className="mt-2 text-sm text-[var(--muted)]">Check back for new listings.</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
