"use client";

import { useState } from "react";

import type { Amenity } from "@/lib/data/amenities";

const categoryOrder = ["compound", "room", "safety", "utilities"];
const categoryLabels: Record<string, string> = {
  compound: "Compound",
  room: "Room",
  safety: "Safety",
  utilities: "Utilities",
};

interface AmenitySelectorProps {
  amenities: Amenity[];
  selectedIds?: string[];
}

export default function AmenitySelector({
  amenities,
  selectedIds = [],
}: AmenitySelectorProps) {
  const [selected, setSelected] = useState(() => new Set(selectedIds));
  const groups = new Map<string, Amenity[]>();

  for (const amenity of amenities) {
    const category =
      amenity.category.trim().toLowerCase().replaceAll(/\s+/g, "_") || "other";
    groups.set(category, [...(groups.get(category) ?? []), amenity]);
  }

  const categories = [
    ...categoryOrder,
    ...Array.from(groups.keys())
      .filter((category) => !categoryOrder.includes(category))
      .sort(),
  ];
  const allSelected =
    amenities.length > 0 && amenities.every((amenity) => selected.has(amenity.id));

  function toggleAll() {
    setSelected(
      allSelected
        ? new Set()
        : new Set(amenities.map((amenity) => amenity.id)),
    );
  }

  function toggleAmenity(amenityId: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(amenityId);
      else next.delete(amenityId);
      return next;
    });
  }

  return (
    <fieldset>
      <legend className="font-serif text-xl font-semibold text-[var(--portal-navy)]">
        Amenities
      </legend>
      <div className="mt-3 flex flex-col gap-4 border-b border-[var(--portal-line)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-[var(--portal-muted)]">
          Select the features available at the hostel. De Crown Agency confirms
          your selections before they appear publicly.
        </p>
        <button
          type="button"
          onClick={toggleAll}
          disabled={amenities.length === 0}
          className="shrink-0 border-b border-[var(--portal-navy)] px-0.5 py-1 text-sm font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {allSelected ? "Clear all amenities" : "Select all amenities"}
        </button>
      </div>

      <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {categories.map((category) => {
          const items = groups.get(category) ?? [];
          const label =
            categoryLabels[category] ??
            category.replaceAll("_", " ").replace(/\b\w/g, (letter) =>
              letter.toUpperCase(),
            );

          return (
            <fieldset
              key={category}
              className="border-t border-[var(--portal-line)] pt-3"
            >
              <legend className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--portal-navy)]">
                {label}
              </legend>
              {items.length > 0 ? (
                <div className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  {items.map((amenity) => (
                    <label
                      key={amenity.id}
                      className="flex items-start gap-2.5 text-sm text-[var(--portal-ink)]"
                    >
                      <input
                        type="checkbox"
                        name="amenityIds"
                        value={amenity.id}
                        checked={selected.has(amenity.id)}
                        onChange={(event) =>
                          toggleAmenity(amenity.id, event.currentTarget.checked)
                        }
                        className="mt-0.5 h-4 w-4 rounded border-[var(--portal-line)] accent-[var(--portal-navy)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
                      />
                      {amenity.name}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-[var(--portal-muted)]">
                  No {label.toLowerCase()} amenities are configured.
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
    </fieldset>
  );
}
