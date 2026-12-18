"use client";

import { useState } from "react";
import { registerPhysicalRoomBatch } from "@/app/admin/inventory/actions";
import AdminRoomCapacityFields from "@/components/admin/AdminRoomCapacityFields";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { generateRoomNumbers } from "@/lib/admin/room-numbers";

export default function AdminBulkRoomForm({ propertyId, roomTypes, features, fieldClassName, buttonClassName }: {
  propertyId: string;
  roomTypes: Array<{ id: string; label: string }>;
  features: Array<{ feature_key: string; display_name: string }>;
  fieldClassName: string;
  buttonClassName: string;
}) {
  const [prefix, setPrefix] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [roomCodes, setRoomCodes] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);
  const count = roomCodes.split(/\r?\n/).filter((code) => code.trim()).length;
  return <form action={registerPhysicalRoomBatch} className="admin-card max-w-2xl rounded-2xl p-5">
    {propertyId ? <input type="hidden" name="propertyId" value={propertyId} /> : null}
    <h3 className="font-serif text-2xl text-[var(--forest)]">Add several rooms</h3>
    <p className="mt-1 text-sm leading-6 text-[var(--muted)]">Generate a numbered range or type room names, one per line. Confirm the same capacity for this group.</p>
    <label className="mt-4 block text-sm font-semibold">Property and room type
      <select name="roomTypeId" required defaultValue={roomTypes.length === 1 ? roomTypes[0].id : ""} className={fieldClassName}>
        <option value="" disabled>Select a room type</option>
        {roomTypes.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
      </select>
    </label>
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--paper)] p-4">
      <p className="text-sm font-semibold">Create a numbered range</p>
      <p className="mt-1 text-xs text-[var(--muted)]">For example: prefix A, first 01 and last 20 create A01–A20.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <label className="min-w-0 text-xs font-semibold">Prefix<input value={prefix} onChange={(event) => setPrefix(event.target.value)} maxLength={70} className={fieldClassName} /></label>
        <label className="min-w-0 text-xs font-semibold">First number<input value={first} onChange={(event) => setFirst(event.target.value)} inputMode="numeric" placeholder="01" className={fieldClassName} /></label>
        <label className="min-w-0 text-xs font-semibold">Last number<input value={last} onChange={(event) => setLast(event.target.value)} inputMode="numeric" placeholder="20" className={fieldClassName} /></label>
      </div>
      {rangeError ? <p role="alert" className="mt-2 text-sm text-rose-800">{rangeError}</p> : null}
      <button type="button" onClick={() => {
        const existing = roomCodes.split(/\r?\n/).map((code) => code.trim()).filter(Boolean);
        const result = generateRoomNumbers(prefix, first, last, existing);
        setRangeError(result.error);
        if (!result.error) setRoomCodes([...existing, ...result.codes].join("\n"));
      }} className="admin-row-action mt-3">Add range to list</button>
    </div>
    <label className="mt-4 block text-sm font-semibold">Room names <span className="font-normal text-[var(--muted)]">· {count} listed</span>
      <textarea name="roomCodes" required rows={6} value={roomCodes} onChange={(event) => setRoomCodes(event.target.value)} placeholder={"A01\nA02\nA03"} className={`${fieldClassName} resize-y`} />
    </label>
    <p className="mt-1 text-xs text-[var(--muted)]">Review and edit the names before saving. Up to 500 unique rooms can be added at once.</p>
    <div className="mt-4"><AdminRoomCapacityFields fieldClassName={fieldClassName} /></div>
    <label className="mt-3 block text-sm font-semibold">Initial status
      <select name="operationalStatus" defaultValue="available" className={fieldClassName}>
        <option value="available">Available</option><option value="maintenance">Maintenance</option><option value="inactive">Inactive</option>
      </select>
    </label>
    {features.length ? <fieldset className="mt-4"><legend className="text-sm font-semibold">Features for every room</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">{features.map((feature) => <label key={feature.feature_key} className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="featureKeys" value={feature.feature_key} />{feature.display_name}</label>)}</div>
    </fieldset> : null}
    <ActionSubmitButton pendingText="Adding rooms…" disabled={roomTypes.length === 0} className={`${buttonClassName} mt-5 w-full disabled:opacity-50`}>Add rooms</ActionSubmitButton>
  </form>;
}
