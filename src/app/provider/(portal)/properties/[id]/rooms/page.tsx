import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertyNav from "@/components/portal/PropertyNav";
import RoomDirectory from "@/components/rooms/RoomDirectory";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getLandlordPropertyOptions } from "@/lib/data/landlord-portal";

export const metadata = { title: "Rooms and occupants" };

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string,string | string[] | undefined>>;
}

async function Rooms({params,searchParams}:Props) {
  const [{id},{provider}] = await Promise.all([params,requireLandlord()]);
  const property = (await getLandlordPropertyOptions(provider.id)).find(row=>row.id===id);
  if (!property) notFound();
  const base = "/provider/properties/"+property.id;
  return <div className="space-y-5">
    <Link href="/provider/properties" className="landlord-link">← My properties</Link>
    <PageHeader eyebrow={property.universities?.name ?? "Property"} title={property.name} description={property.area}/>
    <PropertyNav base={base} view="rooms"/>
    <RoomDirectory propertyId={property.id} searchParams={searchParams}/>
  </div>;
}

export default function Page(props:Props) {
  return <Suspense fallback={<PortalLoading/>}><Rooms {...props}/></Suspense>;
}
