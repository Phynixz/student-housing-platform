import Link from "next/link";
import LegacyRecordLink from "./LegacyRecordLink";

const sections = [
  ["overview","Overview"],
  ["rooms","Rooms"],
  ["occupancy","Occupancy"],
  ["bookings","Bookings"],
  ["finance","Finance"],
  ["requests","Requests"],
  ["information","Listing"],
  ["review","Agency review"],
] as const;
const listing = [["information","Information"], ["photos","Photographs"], ["amenities","Amenities"]] as const;
export function propertyView(view?: string) {
  return [...sections, ...listing].find(([key]) => key === view && key !== "rooms")?.[0] ?? "overview";
}

export default function PropertyNav({ base, view }: {base: string; view: string}) {
  const inListing = listing.some(([key])=>key===view);
  const links = (items: readonly (readonly [string,string])[], selected: string) =>
    items.map(([key,label])=>(
      <Link key={key} aria-current={key===selected?"page":undefined}
        href={base+(key==="rooms"?"/rooms":key==="overview"?"":"?view="+key)}>{label}</Link>
    ));
  return (
    <div>
      <nav className="landlord-tabs" aria-label="Manage this property">{links(sections,inListing?"information":view)}</nav>
      {inListing && <nav className="landlord-subtabs" aria-label="Listing sections">{links(listing,view)}</nav>}
      {view==="overview" && <LegacyRecordLink base={base}/>}
    </div>
  );
}
