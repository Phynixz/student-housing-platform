import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertyImageManager from "@/components/provider/PropertyImageManager";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  getProviderPropertyImageManager,
  serializePropertyImages,
} from "@/lib/data/provider-property-images";

interface ProviderPropertyImagesPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    message?: string;
  }>;
}

async function PropertyImagesContent({
  params,
  searchParams,
}: ProviderPropertyImagesPageProps) {
  const [{ id }, query, { provider }] = await Promise.all([
    params,
    searchParams,
    requireLandlord(),
  ]);
  const property = await getProviderPropertyImageManager(id, provider.id);

  if (!property) {
    notFound();
  }

  if (!["draft", "rejected"].includes(property.publication_status)) {
    redirect(`/provider/properties/${encodeURIComponent(property.id)}`);
  }

  return (
    <div className="space-y-6">
      <Link
        href={`/provider/properties/${property.id}`}
        className="inline-flex text-xs font-semibold text-[var(--portal-muted)] underline-offset-4 hover:text-[var(--portal-navy)] hover:underline"
      >
        Back to property
      </Link>

      <PageHeader
        title="Listing photos"
        description={`Add photos for ${property.name}. Your first photo is the cover students see when the listing is published.`}
      />

      {query.message ? (
        <p
          role="status"
          className="rounded-xl border border-[var(--portal-line)] bg-white px-4 py-3 text-sm text-[var(--portal-ink)]"
        >
          {query.message}
        </p>
      ) : null}

      <PropertyImageManager
        propertyId={property.id}
        propertyName={property.name}
        propertySlug={property.slug}
        publicationStatus={property.publication_status}
        initialImages={serializePropertyImages(property.property_images)}
      />
    </div>
  );
}

export default function ProviderPropertyImagesPage(props: ProviderPropertyImagesPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertyImagesContent {...props} />
    </Suspense>
  );
}
