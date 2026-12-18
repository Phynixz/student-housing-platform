"use client";

import { renamePhysicalRoom, setPhysicalRoomStatus, updatePhysicalRoomOccupancy } from "@/app/admin/inventory/actions";
import AdminRoomCapacityFields from "@/components/admin/AdminRoomCapacityFields";
import AdminStatus from "@/components/admin/AdminStatus";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import type { AdminInventoryData } from "@/lib/data/admin-inventory";

export default function AdminRoomManagement({
  room,
  propertyName,
  roomTypeName,
  features,
  fieldClassName,
  buttonClassName,
}: {
  room: AdminInventoryData["rooms"][number];
  propertyName: string;
  roomTypeName: string;
  features: AdminInventoryData["features"];
  fieldClassName: string;
  buttonClassName: string;
}) {
  const verified = room.capacity_verified_at !== null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-[var(--muted)]"><strong className="text-[var(--forest)]">{propertyName}</strong> · {roomTypeName}</p>
        <AdminStatus tone={verified ? "positive" : "pending"}>{verified ? "Capacity verified" : "Needs verification"}</AdminStatus>
      </div>

      <form action={renamePhysicalRoom} className="admin-card rounded-2xl p-4 sm:p-5">
        <input type="hidden" name="roomId" value={room.id} />
        <input type="hidden" name="propertyId" value={room.property_id} />
        <input type="hidden" name="expectedCode" value={room.room_code} />
        <label className="block text-sm font-semibold">Room name
          <input name="roomCode" required maxLength={80} defaultValue={room.room_code} className={fieldClassName} />
        </label>
        <p className="mt-2 text-xs text-[var(--muted)]">Rooms with booking history keep their existing name.</p>
        <ActionSubmitButton pendingText="Saving name…" className="admin-row-action mt-3">Save room name</ActionSubmitButton>
      </form>

      <div className="grid items-start gap-4 min-[820px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <form action={updatePhysicalRoomOccupancy} className="admin-card space-y-4 p-4 sm:p-5">
          <input type="hidden" name="roomId" value={room.id} />
          <input type="hidden" name="propertyId" value={room.property_id} />
          <div>
            <h3 className="text-base">{verified ? "Edit verified capacity" : "Verify room capacity"}</h3>
            <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
              {verified ? "Set the maximum number of people this room can hold." : "Record the occupancy confirmed during the room inspection."}
            </p>
          </div>
          <AdminRoomCapacityFields initialArrangement={room.occupancy_arrangement ?? "private"} verifiedCapacity={verified ? room.max_occupancy : null} fieldClassName={fieldClassName} />
          {features.length > 0 ? (
            <fieldset className="border-t border-[var(--border)] pt-3">
              <legend className="text-sm font-semibold">Room features</legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {features.map((feature) => (
                  <label key={feature.feature_key} className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-[var(--paper)]">
                    <input type="checkbox" name="featureKeys" value={feature.feature_key} defaultChecked={room.feature_keys.includes(feature.feature_key)} className="size-4 shrink-0 accent-[var(--forest)]" />
                    <span>{feature.display_name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <ActionSubmitButton pendingText="Saving capacity…" className={buttonClassName}>
            {verified ? "Save capacity" : "Verify capacity"}
          </ActionSubmitButton>
        </form>

        <form action={setPhysicalRoomStatus} className="admin-card space-y-4 p-4 sm:p-5">
          <input type="hidden" name="roomId" value={room.id} />
          <input type="hidden" name="propertyId" value={room.property_id} />
          <div>
            <h3 className="text-base">Room status</h3>
            <p className="mt-1 text-sm leading-5 text-[var(--muted)]">Use Maintenance or Inactive to take the room out of service. Existing bookings can block the change.</p>
          </div>
          <label className="block text-sm font-semibold">
            Operational status
            <select name="operationalStatus" defaultValue={room.operational_status} className={fieldClassName}>
              <option value="available">Available</option>
              <option value="maintenance">Maintenance</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <ActionSubmitButton pendingText="Saving status…" className="admin-row-action">Save room status</ActionSubmitButton>
          <p className="text-xs leading-5 text-[var(--muted)]">Choose Inactive to remove a room from new bookings. Its history is kept, and it can be reactivated later.</p>
        </form>
      </div>
    </div>
  );
}
