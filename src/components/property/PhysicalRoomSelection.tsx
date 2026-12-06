import Link from "next/link";

import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";
import type { AvailablePhysicalRoom } from "@/lib/data/public-properties";
import type { StudentPropertyRoomType } from "@/types/property";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

interface PhysicalRoomSelectionProps {
  propertyId: string;
  propertyName: string;
  propertySlug: string;
  universityId: string;
  sessionId: string;
  rooms: AvailablePhysicalRoom[];
  roomTypes: StudentPropertyRoomType[];
  selectedRoomId?: string;
  arrangement?: string;
}

function featureLabel(value: string) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function PhysicalRoomSelection({
  propertyId,
  propertyName,
  propertySlug,
  universityId,
  sessionId,
  rooms,
  roomTypes,
  selectedRoomId,
  arrangement,
}: PhysicalRoomSelectionProps) {
  const selectedArrangement =
    arrangement === "private" || arrangement === "shared" ? arrangement : "all";
  const visibleRooms =
    selectedArrangement === "all"
      ? rooms
      : rooms.filter(
          (room) => room.occupancy_arrangement === selectedArrangement,
        );
  const selectedRoomIsFilteredOut =
    Boolean(selectedRoomId) &&
    rooms.some((room) => room.room_id === selectedRoomId) &&
    !visibleRooms.some((room) => room.room_id === selectedRoomId);
  const selectedRoomIsUnavailable =
    Boolean(selectedRoomId) &&
    !rooms.some((room) => room.room_id === selectedRoomId);
  const filterHref = (value: string) => {
    const query = new URLSearchParams({ sessionId });
    if (value !== "all") query.set("arrangement", value);
    if (selectedRoomId) query.set("physicalRoomId", selectedRoomId);
    return `/properties/${propertySlug}?${query.toString()}#physical-rooms`;
  };

  return (
    <section
      id="physical-rooms"
      className="scroll-mt-24 border-t border-[var(--border)] pt-8"
    >
      <div className="flex flex-col gap-5 border-b border-[var(--border)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
            Verified inventory · {rooms.length}{" "}
            {rooms.length === 1 ? "room" : "rooms"} with open capacity
          </p>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-[#102a56] sm:text-3xl">
            Choose the room you want
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            These are individual rooms at {propertyName} for the selected
            academic session. Your choice is checked again before a hold; we
            will not substitute another room.
          </p>
        </div>
        <nav
          aria-label="Filter rooms by occupancy arrangement"
          className="flex flex-wrap gap-2"
        >
          {[
            ["all", "All rooms"],
            ["private", "Private"],
            ["shared", "Shared"],
          ].map(([value, label]) => (
            <Link
              key={value}
              href={filterHref(value)}
              aria-current={selectedArrangement === value ? "true" : undefined}
              className={[
                "rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]",
                selectedArrangement === value
                  ? "border-[#102a56] bg-[#102a56] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-[#102a56] hover:text-[#102a56]",
              ].join(" ")}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {selectedRoomIsFilteredOut ? (
        <p role="status" className="mt-4 border-l-2 border-[#e8622c] pl-3 text-sm leading-6 text-slate-600">
          Your selected room is hidden by this filter.{" "}
          <Link
            href={filterHref("all")}
            className="font-semibold text-[#102a56] underline underline-offset-2"
          >
            Show all rooms
          </Link>{" "}
          to review it.
        </p>
      ) : selectedRoomIsUnavailable ? (
        <p role="alert" className="mt-4 border-l-2 border-[#c94e1d] pl-3 text-sm leading-6 text-[#7b321b]">
          The room you previously selected no longer has open capacity for
          this session. No other room has been selected for you.
        </p>
      ) : null}

      {visibleRooms.length === 0 ? (
        <div className="border-b border-[var(--border)] px-4 py-10 sm:px-6">
          <p className="font-serif text-xl text-[#102a56]">
            {rooms.length === 0
              ? "No verified rooms have open capacity for this session."
              : `No ${selectedArrangement} rooms have open capacity for this session.`}
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Availability is specific to the academic session. Choose another
            open session or return to Explore to compare residences.
          </p>
          <Link
            href="/explore"
            className="mt-4 inline-flex text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4"
          >
            Explore other residences
          </Link>
        </div>
      ) : (
        <form action="/book" method="get" className="pt-5">
          <input type="hidden" name="step" value="review" />
          <input type="hidden" name="universityId" value={universityId} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="propertyId" value={propertyId} />

          <fieldset>
            <legend className="sr-only">
              Select one verified physical room
            </legend>
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleRooms.map((physicalRoom) => {
                const roomType = roomTypes.find(
                  (room) => room.id === physicalRoom.room_type_id,
                );
                if (!roomType) return null;
                const { requiredFees, total } =
                  getAnnualAccommodationCost(roomType);
                const isSelected =
                  selectedRoomId === physicalRoom.room_id;

                return (
                  <label
                    key={physicalRoom.room_id}
                    className="group relative flex cursor-pointer flex-col border border-slate-200 bg-white p-5 transition-colors hover:border-slate-400 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#102a56] has-[:checked]:border-[#e8622c] has-[:checked]:ring-1 has-[:checked]:ring-[#e8622c] sm:p-6"
                  >
                    <input
                      type="radio"
                      name="physicalRoomId"
                      value={physicalRoom.room_id}
                      required
                      defaultChecked={isSelected}
                      aria-label={`Select room ${physicalRoom.room_code}, ${roomType.name}`}
                      className="peer sr-only"
                    />
                    <span className="flex items-start justify-between gap-4">
                      <span>
                        <span className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                          {roomType.name}
                        </span>
                        <span className="mt-1 block font-serif text-2xl text-[#102a56]">
                          Room {physicalRoom.room_code}
                        </span>
                      </span>
                      <span className="inline-flex min-h-7 items-center border border-[#d8e6dc] bg-[#f3f8f3] px-2.5 text-[11px] font-semibold text-[#245b3e]">
                        Available
                      </span>
                    </span>

                    <span className="mt-5 grid grid-cols-2 border-y border-slate-100 py-4">
                      <span>
                        <span className="block text-[11px] text-slate-500">
                          Arrangement
                        </span>
                        <span className="mt-1 block text-sm font-semibold capitalize text-[#102a56]">
                          {physicalRoom.occupancy_arrangement}
                        </span>
                      </span>
                      <span>
                        <span className="block text-[11px] text-slate-500">
                          Capacity open
                        </span>
                        <span className="mt-1 block text-sm font-semibold tabular-nums text-[#102a56]">
                          {physicalRoom.available_units} of{" "}
                          {physicalRoom.max_occupancy}{" "}
                          {physicalRoom.max_occupancy === 1
                            ? "place"
                            : "places"}
                        </span>
                      </span>
                    </span>

                    <span className="mt-4 block min-h-12">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                        Verified features
                      </span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        {physicalRoom.feature_keys.length > 0 ? (
                          physicalRoom.feature_keys.map((feature) => (
                            <span
                              key={feature}
                              className="border border-slate-200 bg-[#f8f6f1] px-2.5 py-1 text-xs text-slate-700"
                            >
                              {featureLabel(feature)}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-500">
                            No additional features recorded
                          </span>
                        )}
                      </span>
                    </span>

                    <span className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
                      <span>
                        <span className="block text-[11px] text-slate-500">
                          Annual rent
                        </span>
                        <span className="mt-1 block text-lg font-semibold tabular-nums text-[#102a56]">
                          {currencyFormatter.format(roomType.annualRent)}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          Required total incl. fees:{" "}
                          <strong className="tabular-nums text-[#102a56]">
                            {currencyFormatter.format(total)}
                          </strong>
                        </span>
                      </span>
                      <details className="max-w-40 text-right text-xs text-slate-600">
                        <summary className="cursor-pointer font-semibold text-[#102a56] underline underline-offset-2">
                          Fee breakdown
                        </summary>
                        <span className="mt-2 block space-y-1">
                          {requiredFees.map((fee, index) => (
                            <span
                              key={`${fee.label}-${fee.amount}-${index}`}
                              className="flex justify-between gap-3"
                            >
                              <span>{fee.label}</span>
                              <span className="shrink-0 tabular-nums">
                                {currencyFormatter.format(fee.amount)}
                              </span>
                            </span>
                          ))}
                        </span>
                      </details>
                    </span>

                    <span className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-semibold text-[#102a56]">
                      <span className="inline-flex items-center gap-2">
                        <span className="flex size-5 items-center justify-center rounded-full border border-slate-300 text-[10px] text-white group-has-[:checked]:border-[#102a56] group-has-[:checked]:bg-[#102a56]">
                          ✓
                        </span>
                        Select this room
                      </span>
                      <span className="hidden text-xs font-bold uppercase tracking-wide text-[#c94e1d] group-has-[:checked]:inline">
                        Selected
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 flex flex-col gap-4 border-t-2 border-[#102a56] bg-[#102a56] px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/65">
                Your selection
              </p>
              <p className="mt-1 font-serif text-xl">
                Review the exact room before reserving
              </p>
              <p className="mt-1 text-xs leading-5 text-white/75">
                No room is held until you confirm on the next step.
              </p>
            </div>
            <button
              type="submit"
              className="inline-flex min-h-12 shrink-0 items-center justify-center bg-[#e8622c] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cc4d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Review selected room <span aria-hidden="true" className="ml-2">→</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
