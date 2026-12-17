"use client";

import { useState } from "react";

import type { ProposedRoomRange } from "@/lib/provider/proposed-room-ranges";

type RangeFields = { prefix: string; start: string; end: string };

export default function ProposedRoomRanges({ initialRanges }: { initialRanges: ProposedRoomRange[] }) {
  const [ranges, setRanges] = useState<RangeFields[]>(() => initialRanges.length
    ? initialRanges.map((range) => ({
        prefix: range.prefix,
        start: String(range.start).padStart(range.width, "0"),
        end: String(range.end).padStart(range.width, "0"),
      }))
    : [{ prefix: "", start: "", end: "" }]);

  function update(index: number, field: keyof RangeFields, value: string) {
    setRanges((current) => current.map((range, item) => item === index ? { ...range, [field]: value } : range));
  }

  const inputClass = "w-full rounded-xl border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm focus:border-[var(--portal-navy)]";
  return (
    <section className="space-y-3">
      <input type="hidden" name="roomRangesFeature" value="1" />
      <div>
        <h3 className="text-sm font-semibold text-[var(--portal-ink)]">Suggested room numbers (optional)</h3>
        <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
          Add ranges such as A-001 to A-020. The agency must confirm the rooms and capacity before they become available.
        </p>
      </div>
      {ranges.map((range, index) => (
        <fieldset key={index} className="rounded-lg border border-[var(--portal-line)] p-3">
          <legend className="px-1 text-xs font-semibold">Room range {index + 1}</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold">Prefix
              <input name="roomRangePrefix" value={range.prefix} onChange={(event) => update(index, "prefix", event.currentTarget.value)} maxLength={70} placeholder="A-" className={inputClass} />
            </label>
            <label className="text-xs font-semibold">First number
              <input name="roomRangeStart" value={range.start} onChange={(event) => update(index, "start", event.currentTarget.value)} inputMode="numeric" pattern="[0-9]{1,6}" placeholder="001" className={inputClass} />
            </label>
            <label className="text-xs font-semibold">Last number
              <input name="roomRangeEnd" value={range.end} onChange={(event) => update(index, "end", event.currentTarget.value)} inputMode="numeric" pattern="[0-9]{1,6}" placeholder="020" className={inputClass} />
            </label>
          </div>
          {ranges.length > 1 ? <button type="button" onClick={() => setRanges((current) => current.filter((_, item) => item !== index))} className="mt-2 text-xs font-semibold underline">Remove range</button> : null}
        </fieldset>
      ))}
      {ranges.length < 20 ? <button type="button" onClick={() => setRanges((current) => [...current, { prefix: "", start: "", end: "" }])} className="text-sm font-semibold underline">Add another range</button> : null}
    </section>
  );
}
