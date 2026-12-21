"use client";

import { useState } from "react";
import { generateRoomNumbers } from "@/lib/admin/room-numbers";

type Range = { prefix: string; start: number; end: number; width: number };

export default function AdminProposalRooms({ ranges, savedCodes, published = false, publication = true }: { publication?: boolean; ranges?: Range[]; savedCodes?: string[] | null; published?: boolean }) {
  const [rooms, setRooms] = useState<string[]>(() => savedCodes ?? (ranges ?? []).flatMap((range) =>
    Array.from({ length: Math.max(0, Math.min(500, range.end - range.start + 1)) }, (_, index) => range.prefix + String(range.start + index).padStart(range.width, "0")),
  ));
  const [prefix, setPrefix] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
    <input type="hidden" name="roomProposalEditor" value="1" />
    <input type="hidden" name="expectedRoomCodes" value={JSON.stringify(savedCodes ?? null)} />
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h4 className="text-base font-bold text-[var(--forest)]">Rooms for this property</h4>
        <p className="mt-1 text-sm leading-5 text-[var(--muted)]">Review the proposed room names. The agency registers physical rooms only when it confirms capacity and publishes.</p></div>
      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--forest)]">{rooms.length} {rooms.length === 1 ? "room" : "rooms"}</span>
    </div>
    {published ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">This property is already published. Removing a name here does not remove a registered room; use the room register to take existing rooms out of service.</p> : null}
    {rooms.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{rooms.map((room, index) =>
      <div key={index} className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <label className="min-w-0 flex-1 text-xs font-semibold text-[var(--muted)]">Room name
          <input name="roomCode" value={room} maxLength={80} onChange={(event) => setRooms((current) => current.map((value, item) => item === index ? event.target.value : value))} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-[var(--forest)]" />
        </label>
        <button type="button" aria-label={`Remove room ${room || index + 1}`} onClick={() => setRooms((current) => current.filter((_, item) => item !== index))} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-rose-800 hover:bg-rose-50">Remove</button>
      </div>)}</div> : <p className="mt-4 rounded-xl bg-white p-4 text-sm text-[var(--muted)]">No room names yet. Add the actual room names before publishing if students should be able to book.</p>}
    <button type="button" disabled={rooms.length >= 500} onClick={() => setRooms((current) => [...current, ""])} className="mt-3 min-h-10 rounded-xl border border-[var(--forest)] bg-white px-4 text-sm font-semibold text-[var(--forest)] disabled:opacity-50">+ Add a room</button>
    <details className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold text-[var(--forest)]">Add several numbered rooms</summary>
      <p className="mt-2 text-xs text-[var(--muted)]">For example, prefix A and numbers 01 to 20 create A01–A20.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <label className="text-xs font-semibold">Prefix<input value={prefix} onChange={(event) => setPrefix(event.target.value)} maxLength={70} className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm" /></label>
        <label className="text-xs font-semibold">First number<input value={first} onChange={(event) => setFirst(event.target.value)} inputMode="numeric" placeholder="01" className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm" /></label>
        <label className="text-xs font-semibold">Last number<input value={last} onChange={(event) => setLast(event.target.value)} inputMode="numeric" placeholder="20" className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 px-2 text-sm" /></label>
      </div>
      {rangeError ? <p role="alert" className="mt-2 text-sm text-rose-800">{rangeError}</p> : null}
      <button type="button" onClick={() => { const result = generateRoomNumbers(prefix, first, last, rooms); setRangeError(result.error); if (!result.error) setRooms((current) => [...current, ...result.codes]); }} className="mt-3 min-h-10 rounded-lg bg-[var(--forest)] px-4 text-sm font-semibold text-white">Add room range</button>
    </details>
    {publication && rooms.length > 0 && <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">Maximum students in each room
      <select name="roomCapacity" defaultValue="" className="mt-2 min-h-11 w-full rounded-xl border border-[var(--control-border)] bg-white px-3">
        <option value="">Choose confirmed capacity</option>
        {Array.from({ length: 20 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {index === 0 ? "student (private)" : "students (shared)"}</option>)}
      </select>
      <span className="mt-1 block text-xs font-normal text-[var(--muted)]">This capacity applies to every room in this list. Adjust individual rooms later in the room register.</span>
    </label>}
  </section>;
}
