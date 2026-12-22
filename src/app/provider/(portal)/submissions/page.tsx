import { Suspense } from "react";
import Link from "next/link";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import SectionCard from "@/components/portal/SectionCard";
import StatusPill from "@/components/portal/StatusPill";
import RefreshReviewStatus from "@/components/provider/RefreshReviewStatus";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getLandlordProperties } from "@/lib/data/landlord-portal";
import { getLatestPropertyDetailsStatuses } from "@/lib/data/property-details";
import { detailsReviewMeta, getPropertyNextAction, landlordListingStatus } from "@/lib/provider/listing-progress";

export const metadata={title:"Property submissions"};

async function Submissions(){
  const {provider}=await requireLandlord();
  const properties=await getLandlordProperties(provider.id);
  const details=await getLatestPropertyDetailsStatuses(properties.map(p=>p.id),provider.id);
  const rows = properties.map(property=>{
    const latest=details.status==="available"?details.submissions.find(s=>s.property_id===property.id):undefined;
    const status = latest?.status ? detailsReviewMeta[latest.status] : undefined;
    const listing=landlordListingStatus(property.publication_status,property.verification_status,property.room_types.length);
    const next=getPropertyNextAction(property, details.status==="available"?latest?.status??null:undefined,
      latest?.status==="approved" && Boolean(latest.photo_paths?.length) && !latest.photos_published_at);
    return {property,latest,status,listing,next};
  }).sort((a,b)=>(a.next?.priority??9)-(b.next?.priority??9));

  return <div className="space-y-5">
    <PageHeader title="Property submissions" eyebrow="Portfolio" description="Track details review and publication separately. Listings needing your input appear first."
      actions={<><RefreshReviewStatus/><Link className="landlord-button" href="/provider/properties/new">Register a hostel</Link></>}/>
    {details.status!=="available"&&<p role="status">Details review status is temporarily unavailable.</p>}
    <SectionCard title="Review queue" bodyClassName="p-0">
      {!rows.length?<p className="p-5 text-sm">Register your first hostel to begin.</p>:<table className="landlord-table">
        <thead><tr><th>Property</th><th>Details</th><th>Listing</th><th>Next step</th></tr></thead>
        <tbody>{rows.map(({property,latest,status,listing,next})=>{
          const base="/provider/properties/"+property.id;
          return <tr key={property.id}>
            <td data-label="Property"><Link className="landlord-link" href={base+"?view=review"}>{property.name}</Link><small>{property.area}</small></td>
            <td data-label="Details">{status?<StatusPill {...status}/>:details.status==="available"?"Not submitted":"Unavailable"}
              {latest?.feedback&&<small className="line-clamp-3">{latest.feedback}</small>}
            </td>
            <td data-label="Listing"><StatusPill {...listing}/></td>
            <td data-label="Next step"><Link className="landlord-link" href={next?.href??(base+"?view=review")}>{next?.label??"Review history"} →</Link></td>
          </tr>;
        })}</tbody>
      </table>}
    </SectionCard>
  </div>;
}
export default function Page(){return <Suspense fallback={<PortalLoading/>}><Submissions/></Suspense>;}
