import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import HostelRegistrationForm from "@/components/provider/HostelRegistrationForm";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getAmenities } from "@/lib/data/amenities";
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
  await requireLandlord();
  const [universities, amenities, query] = await Promise.all([
    getUniversities(),
    getAmenities(),
    searchParams,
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
        eyebrow="Property submission"
        title="Register a hostel"
        description="Send the property details to De Crown Agency for review. Room inventory and pricing approval remain agency-managed."
      />

      {query.error ? (
        <p
          role="alert"
          className="rounded-xl border border-[var(--portal-red)]/20 bg-[var(--portal-red-soft)] px-4 py-3 text-sm text-[var(--portal-red)]"
        >
          {query.error}
        </p>
      ) : null}

      <HostelRegistrationForm universities={universities} amenities={amenities} />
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
