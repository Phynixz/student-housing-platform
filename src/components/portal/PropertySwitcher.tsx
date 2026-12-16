"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";

import type { LandlordPropertyOption } from "@/lib/data/landlord-portal";

interface PropertySwitcherProps {
  properties: LandlordPropertyOption[];
  selectedId?: string | null;
  basePath: string;
}

export default function PropertySwitcher({
  properties,
  selectedId,
  basePath,
}: PropertySwitcherProps) {
  const router = useRouter();
  const selectId = useId();
  const [pending, startTransition] = useTransition();
  const selected =
    properties.find((property) => property.id === selectedId) ?? null;

  if (properties.length === 0) {
    return null;
  }

  if (properties.length === 1) {
    return (
      <span className="inline-flex items-center gap-2 rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--portal-ink)]">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-[var(--portal-green)]"
        />
        {properties[0].name}
      </span>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        Filter by property
      </label>
      <select
        id={selectId}
        value={selectedId ?? ""}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value;
          startTransition(() => {
            router.push(
              next
                ? `${basePath}?property=${encodeURIComponent(next)}`
                : basePath,
            );
          });
        }}
        className="portal-select min-h-11 w-full min-w-0 rounded-lg border border-[var(--portal-line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--portal-ink)] transition disabled:opacity-60 sm:w-auto sm:min-w-[13rem]"
      >
        <option value="">All properties ({properties.length})</option>
        {properties.map((property) => (
          <option key={property.id} value={property.id}>
            {property.name}
          </option>
        ))}
      </select>
      {selected ? (
        <span className="hidden text-[0.68rem] font-medium text-[var(--portal-muted)] xl:inline">
          {selected.area}
        </span>
      ) : null}
    </div>
  );
}
