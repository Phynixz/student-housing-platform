import Link from "next/link";
import { notFound } from "next/navigation";

import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import "./rooms.css";

type Params = Record<string, string | string[] | undefined>;
type Option = { id: string; name: string };
type Resident = {
  booking: string;
  student: string;
  name: string | null;
  session: string;
  check_in: string | null;
  slot: number;
};
type Room = {
  id: string;
  room_code: string;
  room_type: string;
  property: string;
  property_id: string;
  institution: string;
  annual_rent: number;
  operational_status: string;
  occupancy_arrangement: string | null;
  capacity: number | null;
  session: string | null;
  session_id: string | null;
  session_status: string | null;
  starts_on: string | null;
  ends_on: string | null;
  available: number;
  occupied: number;
  residents: Resident[];
  features: string[];
};
type Directory = {
  total: number;
  rooms: Room[];
  properties: (Option & { institution: string; university_id: string })[];
  sessions: Option[];
};

function id(value: Params[string]) {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) notFound();
  return value;
}

const date = (value: string) => new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function Capacity({ room }: { room: Room }) {
  const { capacity, occupied, available } = room;
  if (!capacity) return <span>Capacity awaiting review</span>;
  const unavailable = Math.max(capacity - occupied - available, 0);
  return (
    <div className="room-capacity">
      <span>{occupied} of {capacity} occupied</span>
      <span className="room-meter" aria-hidden="true" style={{ backgroundSize: (100 / Math.min(20, capacity)) + "% 100%" }}>
        <i style={{ width: (100 * occupied / capacity) + "%" }} />
        <i style={{ width: (100 * unavailable / capacity) + "%" }} />
      </span>
      <small>{available} bookable{unavailable > 0 && " · " + unavailable + " held or unavailable"}</small>
    </div>
  );
}

function RoomDetail({ room, agency }: { room: Room; agency: boolean }) {
  return <>
    <div className="room-facts">
      <div>
        <span className="room-label">{room.property}</span>
        <h2>Room {room.room_code}</h2>
        <p>{room.institution}</p>
      </div>
      <div><span className="room-label">Room type</span>
        <strong>{room.room_type}</strong>
        <p>{room.occupancy_arrangement ?? "Unconfirmed"} · {room.operational_status}</p>
      </div>
      <div><span className="room-label">Annual rent</span>
        <strong>₦{Number(room.annual_rent).toLocaleString("en-NG")}</strong>
        <p>{room.features.join(", ") || "No features listed"}</p>
      </div>
      <Capacity room={room} />
    </div>
    <div className="room-heading">
      <div>
        <h3>Confirmed occupants</h3>
        <p>{room.starts_on && room.ends_on
          ? date(room.starts_on) + " – " + date(room.ends_on) + " · " + room.session_status
          : "No academic session selected"}</p>
      </div>
      {agency && <Link href={"/admin/bookings?propertyId=" + room.property_id}>Property bookings →</Link>}
    </div>
    {room.residents.length ? <table aria-label="Confirmed occupants">
      <thead><tr><th>Student and profile ID</th><th>Booking reference</th><th>Academic session</th><th>Confirmed check-in</th></tr></thead>
      <tbody>{room.residents.map(person => <tr key={person.booking}>
        <td data-label="Student">
          {agency ? <Link href={"/admin/students?id=" + person.student}>{person.name || "Student profile"}</Link>
            : <strong>{person.name || "Name unavailable"}</strong>}
          <small className="room-ref">{person.student}</small>
        </td>
        <td data-label="Booking reference">
          {agency ? <Link className="room-ref" href={"/admin/bookings?id=" + person.booking}>{person.booking}</Link>
            : <span className="room-ref">{person.booking}</span>}
          <small>Allocated · Space {person.slot}</small>
        </td>
        <td data-label="Session">{person.session}</td>
        <td data-label="Confirmed check-in">{person.check_in ? date(person.check_in) : "Awaiting confirmation"}</td>
      </tr>)}</tbody>
    </table> : <p className="room-empty">No confirmed allocations for this room in the selected session.</p>}
  </>;
}

export default async function RoomDirectory({ propertyId, searchParams }: {
  propertyId?: string;
  searchParams: Promise<Params>;
}) {
  // The route chooses the API client. No query parameter can select agency access.
  const agency = propertyId === undefined;
  if (agency) await requireAdmin("/admin/rooms");
  else await requireLandlord();
  const params = await searchParams;
  const property = id(propertyId ?? params.propertyId);
  const institution = agency ? id(params.institution) : null;
  const roomId = id(params.room);
  const session = property || roomId ? id(params.session) : null;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const page = Math.min(80000000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const base = agency ? "/admin/rooms" : "/provider/properties/" + property + "/rooms";
  const query = new URLSearchParams();
  if (agency && property) query.set("propertyId", property);
  if (institution) query.set("institution", institution);
  if (q) query.set("q", q);
  if (page > 1) query.set("page", String(page));
  if (session && property) query.set("session", session);
  const link = (extra: Record<string, string> = {}) => {
    const target = new URLSearchParams(query);
    for (const [key, value] of Object.entries(extra)) target.set(key, value);
    return base + (target.size ? "?" + target : "");
  };
  const options = {
    method: "POST",
    body: JSON.stringify({ p_room: roomId, p_property: property, p_institution: institution,
      p_query: q, p_session: session, p_offset: (page - 1) * 24 }),
  };
  let data: Directory;
  try {
    data = agency ? await adminRest<Directory>("rpc/room_directory", options)
      : await supabaseAuthenticatedRest<Directory>("rpc/room_directory", options);
  } catch {
    return <p role="alert" className="room-empty">Room records are unavailable. Refresh the page or contact the agency.</p>;
  }
  const selected = data.rooms[0];
  if (roomId && !selected) notFound();
  const institutions = new Map(data.properties.map(p => [p.university_id, p.institution]));
  const sessionControl = data.sessions.length > 0 && <label>Academic session
    <select name="session" defaultValue={session ?? (roomId ? selected.session_id ?? "" : "")}>
      {!roomId && <option value="">Current or nearest</option>}
      {data.sessions.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
    </select>
  </label>;
  return <section className="room-register" aria-label="Room directory">
    {roomId ? <>
      <div className="room-heading">
        <Link href={link()}>← All rooms</Link>
        {sessionControl && <form action={base}>
          <input type="hidden" name="room" value={roomId} />
          {Array.from(query).filter(([k]) => k !== "session").map(([key, value]) =>
            <input key={key} type="hidden" name={key} value={value} />)}
          {sessionControl}
          <button type="submit">View session</button>
        </form>}
      </div>
      <RoomDetail room={selected} agency={agency} />
    </> : <>
      <div className="room-heading">
        <div><h2>Physical rooms <span>({data.total})</span></h2>
          <p>Open a room to view confirmed occupants and check-in dates.</p></div>
        {agency && <Link href={"/admin/inventory" + (property ? "?propertyId=" + property : "")}>Manage inventory →</Link>}
      </div>
      <form className="room-filters" action={base}>
        <label>Find a room
          <input name="q" type="search" defaultValue={q} placeholder="Room code or type" maxLength={100} />
        </label>
        {agency && <>
          <label>Institution
            <select name="institution" defaultValue={institution ?? ""}>
              <option value="">All institutions</option>
              {Array.from(institutions).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
            </select>
          </label>
          <label>Property
            <select name="propertyId" defaultValue={property ?? ""}>
              <option value="">All properties</option>
              {data.properties.map(p => <option value={p.id} key={p.id}>{p.name} · {p.institution}</option>)}
            </select>
          </label>
        </>}
        {sessionControl}
        <button type="submit">Search</button>
        {query.size > 0 && <Link href={base}>Clear</Link>}
      </form>
      {data.rooms.length ? <table aria-label="Registered physical rooms">
        <thead><tr><th>Room</th>{agency && <th>Property</th>}<th>Session</th><th>Occupancy</th><th>Status</th></tr></thead>
        <tbody>{data.rooms.map(room => <tr key={room.id}>
          <td data-label="Room">
            <Link href={link({room:room.id})}>{room.room_code} →</Link>
            <small>{room.room_type} · {room.occupancy_arrangement ?? "Unconfirmed"}</small>
          </td>
          {agency && <td data-label="Property">{room.property}<small>{room.institution}</small></td>}
          <td data-label="Session">{room.session ?? "No session"}<small>{room.session_status}</small></td>
          <td data-label="Occupancy"><Capacity room={room} /></td>
          <td data-label="Status">{room.operational_status !== "available" ? room.operational_status :
            room.available > 0 ? "Available" : room.capacity && room.occupied === room.capacity ? "Full" : "Unavailable"}</td>
        </tr>)}</tbody>
      </table> : <p className="room-empty">{query.size ? "No rooms match these filters." : "No physical rooms have been registered yet."}</p>}
      {(page > 1 || data.total > 24) && <nav aria-label="Room pages" className="room-heading">
        {page > 1 && <Link href={link({page:String(page-1)})}>← Previous</Link>}
        <span>Page {page}</span>
        {page * 24 < data.total && <Link href={link({page:String(page+1)})}>Next →</Link>}
      </nav>}
    </>}
  </section>;
}
