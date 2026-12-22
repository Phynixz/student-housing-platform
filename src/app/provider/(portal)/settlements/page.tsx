import { Suspense } from "react";
import { notFound } from "next/navigation";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import ProviderStatement from "@/components/provider/ProviderStatement";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getLandlordPropertyOptions } from "@/lib/data/landlord-portal";

export const metadata = {title:"Settlements"};
interface Props {searchParams:Promise<{property?:string}>}

async function Statements({searchParams}:Props) {
  const [{property},{provider}]=await Promise.all([searchParams,requireLandlord()]);
  const properties=await getLandlordPropertyOptions(provider.id);
  if(property && !properties.some(row=>row.id===property))notFound();
  return <div className="space-y-5">
    <PageHeader title="Settlements" eyebrow="Finance" actions={
      <PropertySwitcher properties={properties} selectedId={property} basePath="/provider/settlements"/>
    }/>
    <ProviderStatement propertyId={property || null}/>
  </div>;
}

export default function Page(props:Props) {
  return <Suspense fallback={<PortalLoading/>}><Statements {...props}/></Suspense>;
}
