"use client";

import { useState } from "react";

export default function AdminRoomCapacityFields({
  initialArrangement = "private",
  verifiedCapacity = null,
  fieldClassName,
}: {
  initialArrangement?: "private" | "shared";
  verifiedCapacity?: number | null;
  fieldClassName: string;
}) {
  const [arrangement, setArrangement] = useState(initialArrangement);
  const [sharedCapacity, setSharedCapacity] = useState(String(Math.max(2, verifiedCapacity ?? 2)));
  const isPrivate = arrangement === "private";
  const capacity = isPrivate ? 1 : Number(sharedCapacity);
  const validCapacity = Number.isSafeInteger(capacity) && capacity >= (isPrivate ? 1 : 2);
  const reduction = verifiedCapacity !== null && validCapacity ? verifiedCapacity - capacity : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,.8fr)] items-end gap-3">
        <label className="min-w-0 text-sm font-semibold">
          Arrangement
          <select
            name="occupancyArrangement"
            value={arrangement}
            onChange={(event) => setArrangement(event.currentTarget.value === "shared" ? "shared" : "private")}
            className={fieldClassName}
          >
            <option value="private">Private</option>
            <option value="shared">Shared</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold">
          Max. occupants
          <input
            name="maxOccupancy"
            type="number"
            min={isPrivate ? 1 : 2}
            step={1}
            required
            readOnly={isPrivate}
            value={isPrivate ? "1" : sharedCapacity}
            onChange={(event) => setSharedCapacity(event.currentTarget.value)}
            className={`${fieldClassName} read-only:bg-[var(--paper)]`}
          />
        </label>
      </div>

      {verifiedCapacity !== null ? (
        <dl className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--paper)] text-sm" aria-live="polite">
          <div className="px-3 py-2.5">
            <dt className="text-xs text-[var(--muted)]">Current limit</dt>
            <dd className="text-lg font-semibold tabular-nums">{verifiedCapacity}</dd>
          </div>
          <div className="border-l border-[var(--border)] px-3 py-2.5">
            <dt className="text-xs text-[var(--muted)]">New limit</dt>
            <dd className="text-lg font-semibold tabular-nums">{validCapacity ? capacity : "—"}</dd>
          </div>
        </dl>
      ) : null}

      {reduction > 0 ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-950" role="status">
          Reduces capacity by {reduction} {reduction === 1 ? "place" : "places"}. Active booking holds or allocations can block this change.
        </p>
      ) : null}
    </div>
  );
}
