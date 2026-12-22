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
  search?: string;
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
  search = "",
  inBooking = false,
}: PhysicalRoomSelectionProps) {
  const selectedArrangement =
    arrangement === "private" || arrangement === "shared" ? arrangement : "all";
  const needle = search.trim().toLocaleLowerCase();
  const groupById = new Map(roomTypes.map(type => [type.id, type]));
  const visibleRooms = rooms.filter(room => {
    const type = groupById.get(room.room_type_id);
    return type && room.available_units > 0 &&
      (selectedArrangement === "all" || room.occupancy_arrangement === selectedArrangement) &&
      (!needle || [room.room_code, type.name, ...room.feature_keys.map(featureLabel)]
        .some(value => value.toLocaleLowerCase().includes(needle)));
  });
  const roomPath = "/properties/" + encodeURIComponent(propertySlug) + "/rooms";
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
    const path = inBooking ? "/book" : roomPath;
    if (!inBooking && needle && value !== "all") query.set("search", search);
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
    <section id="physical-rooms" className="room-register" aria-labelledby="room-register-title">
      <header>
        <div>
          <h2 id="room-register-title">Available rooms</h2>
          <p>{visibleRooms.length} of {rooms.length} rooms at {propertyName}. We check availability again before the hold.</p>
        </div>
        <nav aria-label="Filter rooms by occupancy arrangement">
          {[["all","All rooms"],["private","Private"],["shared","Shared"]].map(([key,label]) => (
            <Link href={filterHref(key)} key={key} aria-current={selectedArrangement === key ? "true" : undefined}>{label}</Link>
          ))}
        </nav>
      </header>
      {!inBooking && rooms.length > 0 && (
        <form className="room-find" action={roomPath + "#physical-rooms"} method="get">
          <input className="dc-field" name="search" type="search" aria-label="Room code, type or feature" defaultValue={search} placeholder="Room code, type or feature" maxLength={80} />
          {selectedArrangement !== "all" && <input type="hidden" name="arrangement" value={selectedArrangement} />}
          {selectedRoomId && <input type="hidden" name="physicalRoomId" value={selectedRoomId} />}
          <button className="dc-button-outline">Search</button>
          {needle && <Link className="student-text-link" href={filterHref("all")}>Clear filters</Link>}
        </form>
      )}
      {selectedRoomIsFilteredOut ? (
        <p role="status" className="py-3">Your selected room is hidden by this filter. <Link className="student-text-link" href={filterHref("all")}>Show all rooms</Link></p>
      ) : selectedRoomIsUnavailable ? (
        <p role="alert" className="py-4">The room you previously selected no longer has open capacity for this session. No other room has been selected for you.</p>
      ) : null}
      {visibleRooms.length === 0 ? (
        <div className="room-empty">
          <p>{rooms.length ? "No rooms match this search." : "No verified rooms have open capacity for this session."}</p>
          <Link href={rooms.length ? filterHref("all") : "/explore"} className="student-text-link">
            {rooms.length ? "Clear filters" : "Explore other residences"}
          </Link>
        </div>
      ) : (
        <div className="room-directory">
          {visibleRooms.map(physicalRoom => {
            const type = groupById.get(physicalRoom.room_type_id)!;
            const { total, requiredFees = [], optionalFees = [] } = getAnnualAccommodationCost(type);
            const available = physicalRoom.available_units;
            const max = physicalRoom.max_occupancy;
            return (
              <article className="relative room-entry" key={physicalRoom.room_id} data-selected={selectedRoomId === physicalRoom.room_id}>
                <div>
                  <h3>Room {physicalRoom.room_code}</h3>
                  <p>{type.name} · {featureLabel(physicalRoom.occupancy_arrangement)}</p>
                </div>
                <div className="room-capacity">
                  <strong>{available} of {max} {max === 1 ? "place" : "places"} open</strong>
                  <meter min={0} max={max} value={available} aria-label="Open places" />
                </div>
                <div className="room-features">
                  <span>Room features</span>
                  <p>{physicalRoom.feature_keys.map(featureLabel).join(" · ") || "No extra features listed"}</p>
                </div>
                <div>
                  <span>{type.feeUnavailable ? "Before service fee" : "Required per year"}</span>
                  <strong className="block">{currencyFormatter.format(total)}</strong>
                  <details className="relative z-[2]">
                    <summary>Fee breakdown</summary>
                    <dl>
                      <div><dt>Rent</dt><dd>{currencyFormatter.format(type.annualRent)}</dd></div>
                      {[...requiredFees, ...optionalFees].map((fee, i) => (
                        <div key={i}>
                          <dt>{fee.label}{fee.required ? "" : " (optional)"}</dt>
                          <dd>{currencyFormatter.format(fee.amount)}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </div>
                <Link href={bookingHref(physicalRoom.room_id)}
                  className="dc-button after:absolute after:inset-0 after:z-[1]"
                  aria-label={"Continue with room " + physicalRoom.room_code}>
                  Select room <span aria-hidden="true">→</span>
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
