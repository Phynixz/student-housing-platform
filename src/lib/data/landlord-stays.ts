import "server-only";
import { notFound } from "next/navigation";
import { getLandlordPropertyOptions } from "@/lib/data/landlord-portal";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
interface Stay {
  id: string;
  property_id: string;
  property: string;
  property_room_id: string;
  room_code: string;
  full_name: string | null;
  session: string;
  academic_session_id: string;
  session_starts_on: string;
  session_ends_on: string;
  confirmed_check_in: string | null;
}

export async function confirmedStays(propertyId?: string, current = false) {
  const {provider} = await requireLandlord();
  const properties = await getLandlordPropertyOptions(provider.id);
  const owned = properties.filter(p=>!propertyId || p.id===propertyId);
  if(propertyId && !owned.length) notFound();
  const today = new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Lagos"});
  const rows: Stay[] = [];
  for(let i=0;i<owned.length;i+=40){
    const scope=owned.slice(i,i+40).map(p=>p.id);
    for(let offset=0;;offset+=200){
      const filters = new URLSearchParams({
        select:"id,property_id,property,property_room_id,room_code,full_name,session,academic_session_id,session_starts_on,session_ends_on,confirmed_check_in",
        provider_id:"eq."+provider.id,
        property_id:"in.("+scope.join(",")+")",
        confirmed:"is.true",
        order:"session_starts_on.desc,property.asc,room_code.asc,id.asc",
        ...(current ? {session_starts_on:"lte."+today,session_ends_on:"gt."+today}:{}),
        limit:"200",offset:String(offset),
      });
      const page = await supabaseSecretRest<Stay[]>("stay_directory?"+filters);
      rows.push(...page);
      if(page.length<200)break;
    }
  }
  return { rows, properties, today };
}

