import Link from "next/link";

import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";
import type { AvailablePhysicalRoom } from "@/lib/data/public-properties";
import type { StudentPropertyRoomType } from "@/types/property";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

interface PhysicalRoomSelectionProps {
  propertyId: string;
  propertyName: string;
  propertySlug: string;
  universityId: string;
  rooms: AvailablePhysicalRoom[];
  roomTypes: StudentPropertyRoomType[];
  selectedRoomId?: string;
  arrangement?: string;
  inBooking?: boolean;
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
  rooms,
  roomTypes,
  selectedRoomId,
  arrangement,
  inBooking = false,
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
    const query = new URLSearchParams();
    if (inBooking) {
      query.set("step", "roomType");
      query.set("universityId", universityId);
      query.set("propertyId", propertyId);
    }
    if (value !== "all") query.set("arrangement", value);
    if (selectedRoomId) query.set("physicalRoomId", selectedRoomId);
    const path = inBooking ? "/book" : `/properties/${propertySlug}`;
    return `${path}?${query.toString()}#physical-rooms`;
  };
  const bookingHref = (physicalRoomId: string) => {
    const query = new URLSearchParams({
      step: "student",
      universityId,
      propertyId,
      physicalRoomId,
    });
    return `/book?${query.toString()}`;
  };

  return (
    <section
      id="physical-rooms"
      className="scroll-mt-24 pt-7 sm:pt-8"
    >
      <div className="flex flex-col gap-5 border-b border-[#e4edf5] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
            Rooms for your stay · {rooms.length}{" "}
            {rooms.length === 1 ? "room" : "rooms"} with open capacity
          </p>
          <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-[#102a56] sm:text-3xl">
            Choose the room you want
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Explore room types at {propertyName}, then choose your exact room.
            Availability is checked again before a hold.
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Continue from a room card to confirm your details and review the
            booking. No room is held from this page; checkout availability is
            shown after a hold is created.
          </p>
        </div>
        {rooms.length > 0 ? <nav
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
        </nav> : null}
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
        <div className="mt-5 rounded-2xl bg-[#f2f7fc] px-5 py-7 sm:px-6">
          <p className="font-serif text-xl text-[#102a56]">
            {rooms.length === 0
              ? "No verified rooms have open capacity for this session."
              : `No ${selectedArrangement} rooms have open capacity for this session.`}
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            {rooms.length === 0
              ? "Rooms may still be awaiting verification or may have no open places. Check back later or explore another residence."
              : "Try another room filter to see more options."}
          </p>
          <Link
            href="/explore"
            className="mt-4 inline-flex text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4"
          >
            Explore other residences
          </Link>
        </div>
      ) : (
        <div className="space-y-4 pt-5">
          {roomTypes.map((group) => {
            const groupRooms = visibleRooms.filter((room) => room.room_type_id === group.id);
            if (groupRooms.length === 0) return null;
            const groupTotal = getAnnualAccommodationCost(group).total;
            return (
              <details key={group.id} open={groupRooms.some((room) => room.room_id === selectedRoomId) || undefined} className="group overflow-hidden rounded-3xl border border-[#dce7f2] bg-white shadow-sm">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-4 rounded-3xl px-5 py-5 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#102a56] sm:px-7 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-4">
                    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e9f3fa] text-lg font-semibold text-[#244c77]">{groupRooms.length}</span>
                    <span><span className="block font-serif text-xl font-medium text-[#102a56] sm:text-2xl">{group.name}</span><span className="mt-1 block text-sm text-slate-600">{groupRooms.length} {groupRooms.length === 1 ? "room" : "rooms"} available · {currencyFormatter.format(groupTotal)} {group.feeUnavailable ? "before service fee" : "total per year"}</span></span>
                  </span>
                  <span className="flex items-center gap-2 rounded-full bg-[#102a56] px-4 py-2.5 text-xs font-semibold text-white"><span className="group-open:hidden">View rooms</span><span className="hidden group-open:inline">Hide rooms</span><span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span></span>
                </summary>
                <div className="grid gap-4 border-t border-[#e4edf5] bg-[#f6f9fc] p-4 sm:p-5 xl:grid-cols-2">
          {groupRooms.map((physicalRoom) => {
            const roomType = roomTypes.find(
              (room) => room.id === physicalRoom.room_type_id,
            );
            if (!roomType) return null;
            const { requiredFees, total } =
              getAnnualAccommodationCost(roomType);
            const isSelected = selectedRoomId === physicalRoom.room_id;
            const hasLimitedCapacity =
              physicalRoom.available_units < physicalRoom.max_occupancy;

            return (
              <article
                key={physicalRoom.room_id}
                className={`relative flex flex-col rounded-2xl border bg-white p-5 transition-colors hover:border-[#e8622c] focus-within:ring-2 focus-within:ring-[#e8622c] sm:p-6 ${inBooking ? "shadow-[var(--dc-shadow)]" : ""} ${
                  isSelected
                    ? "border-[#e8622c] ring-1 ring-[#e8622c]"
                    : "border-slate-200 hover:border-slate-400"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                      {roomType.name}
                    </p>
                    <h3 className="mt-1 font-serif text-2xl text-[#102a56]">
                      Room {physicalRoom.room_code}
                    </h3>
                  </div>
                  <span
                    className={`inline-flex min-h-7 items-center border px-2.5 text-[11px] font-semibold ${
                      hasLimitedCapacity
                        ? "border-[#f0d7b5] bg-[#fff8ed] text-[#8a4b10]"
                        : "border-[#d8e6dc] bg-[#f3f8f3] text-[#245b3e]"
                    }`}
                  >
                    {hasLimitedCapacity
                      ? `Limited · ${physicalRoom.available_units} ${
                          physicalRoom.available_units === 1 ? "place" : "places"
                        } open`
                      : "Available"}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 border-y border-slate-100 py-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Arrangement</p>
                    <p className="mt-1 text-sm font-semibold capitalize text-[#102a56]">
                      {physicalRoom.occupancy_arrangement}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Capacity open</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[#102a56]">
                      {physicalRoom.available_units} of{" "}
                      {physicalRoom.max_occupancy}{" "}
                      {physicalRoom.max_occupancy === 1 ? "place" : "places"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 min-h-12">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                    Verified features
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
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
                  </div>
                </div>

                <div className="mt-auto">
                  <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-[11px] text-slate-500">Annual rent</p>
                      <p className="mt-1 text-lg font-semibold tabular-nums text-[#102a56]">
                        {currencyFormatter.format(roomType.annualRent)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {roomType.feeUnavailable ? "Subtotal before service fee" : "Required total incl. fees"}{" "}
                        <strong className="tabular-nums text-[#102a56]">
                          {currencyFormatter.format(total)}
                        </strong>
                      </p>
                    </div>
                    <details className="relative z-[2] max-w-40 text-right text-xs text-slate-600">
                      <summary className="cursor-pointer font-semibold text-[#102a56] underline underline-offset-2">
                        Fee breakdown
                      </summary>
                      <div className="mt-2 space-y-1">
                        {requiredFees.map((fee, index) => (
                          <div
                            key={`${fee.label}-${fee.amount}-${index}`}
                            className="flex justify-between gap-3"
                          >
                            <span>{fee.label}</span>
                            <span className="shrink-0 tabular-nums">
                              {currencyFormatter.format(fee.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>
                  </div>

                  <Link
                    href={bookingHref(physicalRoom.room_id)}
                    className={`${inBooking ? "dc-button mt-5 w-full" : "mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#e8622c] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cc4d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]"} after:absolute after:inset-0 after:z-[1] after:rounded-2xl after:content-['']`}
                  >
                    Continue with room {physicalRoom.room_code}
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
