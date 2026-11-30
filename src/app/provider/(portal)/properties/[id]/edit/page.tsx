import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import PageHeader from "@/components/portal/PageHeader";
import HostelRegistrationForm from "@/components/provider/HostelRegistrationForm";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getEditableProviderProperty } from "@/lib/data/provider-properties";
import { getUniversities } from "@/lib/data/universities";

export const instant = false;

interface EditPropertyPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditPropertyPage({
  params,
}: EditPropertyPageProps) {
  const [{ id }, { provider }] = await Promise.all([params, requireLandlord()]);
  const [property, universities] = await Promise.all([
    getEditableProviderProperty(id, provider.id),
    getUniversities(),
  ]);

  if (!property) {
    notFound();
  }

  if (!["draft", "rejected"].includes(property.publication_status)) {
    redirect(
      `/provider/properties/${encodeURIComponent(id)}?message=${encodeURIComponent("Property information is locked while the agency reviews or manages this listing.")}`,
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href={`/provider/properties/${encodeURIComponent(property.id)}`}
        className="inline-flex text-xs font-semibold text-[var(--portal-muted)] underline-offset-4 hover:text-[var(--portal-navy)] hover:underline"
      >
        Back to property
      </Link>

      <PageHeader
        eyebrow="Property submission"
        title="Edit property information"
        description="Update the property basics requested by De Crown Agency. Room counts, availability, pricing approval and operations remain agency-managed."
      />

      <HostelRegistrationForm
        mode="edit"
        property={property}
        universities={universities}
        amenities={[]}
      />

      <section className="border-t border-[var(--portal-line)] pt-5">
        <h2 className="font-serif text-lg font-semibold text-[var(--portal-navy)]">
          Proposals and photographs
        </h2>
        <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">
          Room type, annual rent, required fees, amenities and review photographs
          are managed separately from property basics.
        </p>
        <Link
          href={`/provider/properties/${encodeURIComponent(property.id)}/details`}
          className="mt-3 inline-flex text-sm font-semibold text-[var(--portal-navy)] underline underline-offset-4"
        >
          Edit proposals and photographs
        </Link>
      </section>
    </div>
  );
}
