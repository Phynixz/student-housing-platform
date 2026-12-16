import Link from "next/link";

import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import type { University } from "@/lib/data/universities";

interface ExploreFiltersProps {
  universities: University[];
  roomTypes: string[];
  university: string;
  area: string;
  budget: string;
  roomType: string;
  sort: string;
  location: string;
  canSortInventory: boolean;
  facilities: string[];
  facility: string;
}

const fieldClass = "dc-field";
const budgets = [250000, 500000, 750000, 1000000, 1500000, 2000000, 3000000, 5000000, 10000000];

export default function ExploreFilters({ universities, roomTypes, university, area, budget, roomType, sort, location, canSortInventory, facilities, facility }: ExploreFiltersProps) {
  const roomOptions = Array.from(new Set([...roomTypes, roomType])).filter(Boolean).sort((a, b) => a.localeCompare(b));
  const facilityOptions = Array.from(new Set([...facilities, facility])).filter(Boolean);
  const extraCount = [area, budget, roomType, facility].filter(Boolean).length;
  const customBudget = Number(budget) > 0 && !budgets.includes(Number(budget));

  return (
    <form action="/explore" method="get" aria-label="Filter residences" className="dc-panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dc-line)] pb-2">
        <h2 className="font-serif text-xl text-[var(--ink)]">Filter homes</h2>
        <Link href="/explore" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--dc-action)] underline underline-offset-4">Reset</Link>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:max-md:grid-cols-2 md:max-lg:grid-cols-3">
        <label className="min-w-0">
          <span className="mb-1.5 block text-xs font-bold">Residence or location</span>
          <input name="location" type="search" defaultValue={location} placeholder="e.g. Malete" className={fieldClass} />
        </label>
        <div className="min-w-0">
          <label htmlFor="explore-university" className="mb-1.5 block text-xs font-bold">University</label>
          {universities.length ? (
            <UniversitySearchSelect universities={universities} id="explore-university" name="university" value={university} valueMode="name" placeholder="Any university" inputClassName={fieldClass} />
          ) : (
            <input id="explore-university" name="university" value={university} type="text" readOnly placeholder="University search unavailable" className={fieldClass} />
          )}
        </div>
        <label className="min-w-0">
          <span className="mb-1.5 block text-xs font-bold">Sort by</span>
          <select name="sort" defaultValue={sort} className={fieldClass}>
            <option value="recent">Recently added</option>
            <option value="rent-low">Annual cost, low to high</option>
            <option value="rent-high">Annual cost, high to low</option>
            {canSortInventory ? <option value="availability">Most verified inventory</option> : null}
          </select>
        </label>
      </div>
      <details className="group mt-3 border-t border-[var(--border)] pt-2" open={extraCount > 0 || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold outline-offset-2 marker:content-none [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="group-open:rotate-90">▸</span>
          More filters {extraCount > 0 ? `(${extraCount})` : ""}
        </summary>
        <div className="grid grid-cols-1 gap-3 pt-2 sm:max-lg:grid-cols-2">
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-bold">Neighbourhood</span>
            <input name="area" defaultValue={area} placeholder="Any neighbourhood" className={fieldClass} />
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-bold">Maximum annual cost</span>
            <select name="budget" defaultValue={budget} className={fieldClass}>
              <option value="">Any budget</option>
              {[...budgets, ...(customBudget ? [Number(budget)] : [])].sort((a, b) => a - b).map((limit) => (
                <option key={limit} value={limit}>Up to ₦{limit.toLocaleString("en-NG")}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-bold">Room type</span>
            <select name="roomType" defaultValue={roomType} className={fieldClass}>
              <option value="">Any room type</option>
              {roomOptions.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          {facilityOptions.length ? (
            <label className="min-w-0">
              <span className="mb-1.5 block text-xs font-bold">Listed facility</span>
              <select name="facility" defaultValue={facility} className={fieldClass}>
                <option value="">Any facility</option>
                {facilityOptions.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      </details>
      <button type="submit" className="dc-button mt-3 w-full">Apply filters</button>
    </form>
  );
}
