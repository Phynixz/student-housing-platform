"use client";

import { useState } from "react";

type Range = { prefix: string; start: number; end: number; width: number };

export default function AdminProposalRooms({ ranges, savedCodes, published = false }: { ranges?: Range[]; savedCodes?: string[] | null; published?: boolean }) {
  const [rooms, setRooms] = useState<string[]>(() => savedCodes ?? (ranges ?? []).flatMap((range) =>
    Array.from({ length: Math.max(0, Math.min(500, range.end - range.start + 1)) }, (_, index) => range.prefix + String(range.start + index).padStart(range.width, "0")),
  ));
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
    <input type="hidden" name="roomProposalEditor" value="1" />
    <input type="hidden" name="expectedRoomCodes" value={JSON.stringify(savedCodes ?? null)} />
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h4 className="text-base font-bold text-[var(--forest)]">Rooms for this property</h4>
        <p className="mt-1 text-sm leading-5 text-[var(--muted)]">Check each room name. Add, rename or remove rooms before approval; your changes are saved when you publish.</p></div>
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
    {rooms.length > 0 && <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">Maximum students in each room
      <select name="roomCapacity" defaultValue="" className="mt-2 min-h-11 w-full rounded-xl border border-[var(--control-border)] bg-white px-3">
        <option value="">Choose confirmed capacity</option>
        {Array.from({ length: 20 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {index === 0 ? "student (private)" : "students (shared)"}</option>)}
      </select>
      <span className="mt-1 block text-xs font-normal text-[var(--muted)]">This capacity applies to every room in this list. Adjust individual rooms later in the room register.</span>
    </label>}
  </section>;
}
