import Link from "next/link";
import { confirmedStays } from "@/lib/data/landlord-stays";
import SectionCard from "@/components/portal/SectionCard";
import { formatDate } from "@/lib/format";

type RegisterProps = {
  propertyId?: string;
  current?: boolean;
  embedded?: boolean;
  query?: string;
};

export default async function StayRegister({propertyId,current=false,embedded=false,query}:RegisterProps){
  const {rows,properties,today} = await confirmedStays(propertyId,current);
  const search=typeof query==="string" ? query.trim().toLowerCase() : "";
  const matches=rows.filter(r=>!search || [r.id,r.property,r.full_name,r.session,r.room_code].some(value=>value?.toLowerCase().includes(search)));
  const title = current ? "Current occupants" : "Confirmed bookings";
  return <SectionCard title={title+" · "+matches.length}
    description={current?"Confirmed bookings in current academic sessions. A confirmed date does not establish physical arrival.":"Allocated rooms across past, current and upcoming sessions. Holds and cancelled stays are excluded."}
    bodyClassName="p-0">
    <form className="landlord-filter">
      {embedded ? <input type="hidden" name="view" value="bookings"/> :
        <label>Property<select name="property" defaultValue={propertyId}>
          <option value="">All properties</option>
          {properties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>}
      <label>Search {current?"occupants":"bookings"}<input name="q" type="search" maxLength={100} defaultValue={search} placeholder="Student, room, session or reference"/></label>
      <button className="landlord-button">Search</button>
      {(search || (!embedded&&propertyId)) && <Link className="landlord-link" href={embedded?"?view=bookings":current?"/provider/occupants":"/provider/bookings"}>Clear</Link>}
    </form>
    {!matches.length?<p className="p-5 text-sm">{rows.length?"No records match your search.":current?"No confirmed occupants for the current session.":"No confirmed bookings here yet."}</p>:
    <table className="landlord-table">
      <caption className="sr-only">{title}</caption>
      <thead><tr><th>Student</th><th>Room</th><th>Academic session</th><th>Confirmed check-in</th></tr></thead>
      <tbody>{matches.map(row=>{
        const base="/provider/properties/"+row.property_id;
        return <tr key={row.id} id={"occupant-"+row.id}>
          <td data-label="Student"><strong>{row.full_name || "Name unavailable"}</strong>
            <details><summary>Booking reference</summary><span className="font-mono">{row.id}</span></details>
          </td>
          <td data-label="Room"><Link className="landlord-link" href={base+"/rooms?room="+row.property_room_id+"&session="+row.academic_session_id}>{row.room_code} →</Link>
            {!embedded&&<small>{row.property}</small>}
          </td>
          <td data-label="Session"><strong>{row.session}</strong>
            <small>{today<row.session_starts_on?"Upcoming":today>=row.session_ends_on?"Past":"Current"} · {formatDate(row.session_starts_on)} – {formatDate(row.session_ends_on)}</small>
          </td>
          <td data-label="Confirmed check-in">{row.confirmed_check_in?formatDate(row.confirmed_check_in):"Awaiting confirmation"}
            <Link className="landlord-link block" href={base+"?view=requests&booking="+row.id}>Ask agency</Link>
          </td>
        </tr>;
      })}</tbody>
    </table>}
  </SectionCard>;
}
