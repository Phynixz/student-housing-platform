import SectionCard from "@/components/portal/SectionCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export default async function RoomSessions({propertyId}:{propertyId:string}) {
  const {provider}=await requireLandlord();
  const rooms=await supabaseSecretRest<{
    room_code:string;operational_status:string;session:string|null;held:number;occupied:number;max_occupancy:number;
  }[]>("landlord_room_sessions?select=room_code,operational_status,session,held,occupied,max_occupancy&provider_id=eq."+
    provider.id+"&property_id=eq."+encodeURIComponent(propertyId)+"&order=session.desc,room_code.asc");
  if(!rooms.length)return null;
  return <SectionCard title="Room history by session" bodyClassName="p-0">
    <table className="landlord-table">
      <thead><tr>{["Room","Session","Status","Capacity","Held","Occupied"].map(label=><th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rooms.map((room,i)=><tr key={i}>
        <td data-label="Room">{room.room_code}</td>
        <td data-label="Session">{room.session??"No session"}</td>
        <td data-label="Status">{room.operational_status.replaceAll("_"," ")}</td>
        <td data-label="Capacity">{room.max_occupancy}</td>
        <td data-label="Held">{room.held}</td>
        <td data-label="Occupied">{room.occupied}</td>
      </tr>)}</tbody>
    </table>
  </SectionCard>;
}
