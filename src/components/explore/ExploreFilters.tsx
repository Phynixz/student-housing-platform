"use client";

import { useMemo, useState } from "react";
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
}

export default function ExploreFilters({
  universities,
  roomTypes,
  university,
  area,
  budget,
  roomType,
  sort,
  location,
}: ExploreFiltersProps) {
  const [universityValue, setUniversityValue] = useState(university);

  const availableRoomTypes = useMemo(
    () =>
      Array.from(new Set([...roomTypes, ...(roomType ? [roomType] : [])]))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [roomTypes, roomType],
  );

  function handleUniversityChange(value: string) {
    setUniversityValue(value);
  }

  return (
    <form
      action="/explore"
      method="get"
      className="space-y-5 border-t-2 border-[#102a56] bg-white p-4 sm:p-5"
    >
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <h2 className="text-sm font-semibold text-[#102a56]">Filter residences</h2>
        <Link href="/explore" className="text-xs font-medium text-[#c94e1d] hover:underline">Clear all</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <label>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">Search accommodation</span>
          <input
            type="search"
            name="location"
            defaultValue={location}
            placeholder="Residence, campus or location"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56]"
          />
        </label>
        <div>
          <label htmlFor="explore-university" className="mb-1.5 block text-xs font-semibold text-slate-700">
            University
          </label>
          <UniversitySearchSelect
            universities={universities}
            id="explore-university"
            name="university"
            value={universityValue}
            valueMode="name"
            onValueChange={handleUniversityChange}
            placeholder="Type a university name..."
            inputClassName="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56]"
          />
          <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">
            Search by university name or state.
          </p>
        </div>

        <label>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">
            Area / neighbourhood
          </span>
          <input
            type="text"
            name="area"
            defaultValue={area}
            placeholder="e.g. Malete"
            className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">
            Maximum budget
          </span>
          <select
            name="budget"
            defaultValue={budget}
            className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          >
            <option value="">Any budget</option>
            <option value="250000">Up to ₦250,000</option>
            <option value="500000">Up to ₦500,000</option>
            <option value="750000">Up to ₦750,000</option>
            <option value="1000000">Up to ₦1,000,000</option>
            <option value="1500000">Up to ₦1,500,000</option>
            <option value="2000000">Up to ₦2,000,000</option>
            <option value="3000000">Up to ₦3,000,000</option>
            <option value="5000000">Up to ₦5,000,000</option>
            <option value="10000000">Up to ₦10,000,000</option>
          </select>
        </label>

        <label>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">
            Room type
          </span>
          <select
            name="roomType"
            defaultValue={roomType}
            className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          >
            <option value="">Any room type</option>
            {availableRoomTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">
            Sort by
          </span>
          <select
            name="sort"
            defaultValue={sort}
            className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          >
            <option value="recent">Recently added</option>
            <option value="rent-low">Rent: low to high</option>
            <option value="rent-high">Rent: high to low</option>
            <option value="availability">Most verified inventory</option>
          </select>
        </label>

        <div>
          <button
            type="submit"
            className="w-full whitespace-nowrap rounded-full bg-[#102a56] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#1a3a70]"
          >
            Apply filters
          </button>
        </div>
      </div>

    </form>
  );
}
