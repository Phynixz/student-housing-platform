import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import HostelRegistrationForm from "@/components/provider/HostelRegistrationForm";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getAmenities } from "@/lib/data/amenities";
import { isReportedPhysicalRoomCountAvailable } from "@/lib/data/property-details";
import { getUniversities } from "@/lib/data/universities";

export const metadata: Metadata = {
  title: "Register a hostel",
};

interface RegisterHostelPageProps {
  searchParams: Promise<{ error?: string }>;
}

async function RegisterHostelContent({
  searchParams,
}: RegisterHostelPageProps) {
  const { provider } = await requireLandlord();
  const [universities, amenities, query, roomCountAvailable] = await Promise.all([
    getUniversities(),
    getAmenities(),
    searchParams,
    isReportedPhysicalRoomCountAvailable(provider.id),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/provider/properties"
        className="inline-flex text-xs font-semibold text-[var(--portal-muted)] underline-offset-4 hover:text-[var(--portal-navy)] hover:underline"
      >
        Back to my properties
      </Link>

      <PageHeader
        title="Register a hostel"
        description="Enter the property information, save your draft, then add photos and send your details for review."
      />

      {query.error ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--portal-red)]/20 bg-[var(--portal-red-soft)] px-4 py-3 text-sm text-[var(--portal-red)]"
        >
          {query.error}
        </p>
      ) : null}

      {!roomCountAvailable ? (
        <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
          Hostel registration is temporarily unavailable because the physical-room
          count cannot yet be saved. Contact De Crown Agency for assistance.
        </p>
      ) : null}
      <div className="max-w-4xl">
        <HostelRegistrationForm universities={universities} amenities={amenities} roomCountAvailable={roomCountAvailable} />
      </div>
    </div>
  );
}

export default function RegisterHostelPage(props: RegisterHostelPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <RegisterHostelContent {...props} />
    </Suspense>
  );
}
