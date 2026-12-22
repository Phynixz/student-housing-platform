import { Suspense } from "react";
import Link from "next/link";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import SectionCard from "@/components/portal/SectionCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getLandlordPropertyOptions } from "@/lib/data/landlord-portal";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import {formatDate} from "@/lib/format";

export const metadata={title:"Agency requests"};

async function RequestQueue(){
  const {provider,user}=await requireLandlord();
  const properties=await getLandlordPropertyOptions(provider.id);
  const changes=properties.length?await supabaseSecretRest<{
    property_id:string;status:string;kind:string;created_at:string;
  }[]>("portal_requests?requester=eq."+user.id+"&select=property_id,status,kind,created_at&order=created_at.desc&limit=500"):[];
  return <div className="space-y-5">
    <PageHeader title="Agency requests" eyebrow="De Crown Agency" description="Choose a property to request help with a booking, propose a price change or check repairs."/>
    <SectionCard title="Requests by property" description="Recent activity covers your latest 500 requests. Open a property for its history." bodyClassName="p-0">
      {!properties.length?<p className="p-5 text-sm">Register a hostel before requesting a listing change. For other questions, <Link className="landlord-link" href="/support">contact support</Link>.</p>:
      <table className="landlord-table">
        <thead><tr><th>Property</th><th>Last request</th><th>Status</th><th>Agency help</th></tr></thead>
        <tbody>{properties.map(p=>{
          const last=changes.find(r=>r.property_id===p.id);
          const base="/provider/properties/"+p.id;
          return <tr key={p.id}>
            <td data-label="Property"><Link className="landlord-link" href={base}>{p.name}</Link><small>{p.area}</small></td>
            <td data-label="Last request">{last?<>{last.kind.replaceAll("_"," ")}<small>{formatDate(last.created_at)}</small></>:"No recent requests"}</td>
            <td data-label="Status">{last?.status.replaceAll("_"," ")??"—"}</td>
            <td data-label="Agency help"><Link className="landlord-link" href={base+"?view=requests"}>Open requests →</Link></td>
          </tr>;
        })}</tbody>
      </table>}
    </SectionCard>
  </div>;
}
export default function Page(){return <Suspense fallback={<PortalLoading/>}><RequestQueue/></Suspense>;}
