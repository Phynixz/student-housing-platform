import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import StayRegister from "@/components/provider/StayRegister";

export const metadata = { title: "Occupants" };

interface Props { searchParams: Promise<{property?:string;q?:string}> }
async function Register({searchParams}: Props) {
  const {property,q}=await searchParams;
  return <div className="space-y-5">
    <PageHeader title="Occupants" eyebrow="Portfolio" actions={
      <Link className="landlord-link" href={"/provider/bookings"+(property?"?property="+encodeURIComponent(property):"")}>All confirmed bookings →</Link>
    }/>
    <StayRegister propertyId={property} query={q} current={true}/>
  </div>;
}

export default function Page(props:Props) {
  return <Suspense fallback={<PortalLoading/>}><Register {...props}/></Suspense>;
}
