import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import StayRegister from "@/components/provider/StayRegister";

export const metadata = { title: "Bookings" };

interface Props { searchParams: Promise<{property?:string;q?:string}> }
async function Register({searchParams}: Props) {
  const {property,q}=await searchParams;
  return <div className="space-y-5">
    <PageHeader title="Bookings" eyebrow="Portfolio" actions={
      <Link className="landlord-link" href={"/provider/occupants"+(property?"?property="+encodeURIComponent(property):"")}>Current occupants →</Link>
    }/>
    <StayRegister propertyId={property} query={q} current={false}/>
  </div>;
}

export default function Page(props:Props) {
  return <Suspense fallback={<PortalLoading/>}><Register {...props}/></Suspense>;
}
