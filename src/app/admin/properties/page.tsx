import Link from "next/link";
import { Suspense } from "react";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPropertyEvidence from "@/components/admin/AdminPropertyEvidence";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { getAdminPropertyEvidence, requireAdmin } from "@/lib/data/admin";
import { getAdminPropertyRegister, propertyStateLabels } from "@/lib/data/admin-property-register";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminRegisterPageProps {
  searchParams: Promise<{ property?: string }>;
}

async function PropertyRegister({ searchParams }: AdminRegisterPageProps) {
  await requireAdmin("/admin/properties");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Property register" />;
  }

  const { property: selectedId } = await searchParams;
  if (typeof selectedId === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(selectedId)) {
    const property = await getAdminPropertyEvidence(selectedId);
    const isPublic = property?.publication_status === "published" && property.verification_status === "verified" && property.room_types.length > 0;
    return (
      <div className="admin-page">
        <Link href="/admin/properties" className="admin-row-action mb-4">Back to register</Link>
        <AdminPageHeading title={property?.name ?? "Property unavailable"}>
          {property ? "Inspect the recorded property information and listing status." : "Return to the property register to find this record."}
        </AdminPageHeading>
        {property ? (
          <div className="admin-listing-evidence mt-5">
            <AdminPropertyEvidence property={property} />
            <section className="admin-review-evidence-section self-start">
              <h3>Listing controls</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <AdminStatus>{property.publication_status.replaceAll("_", " ")}</AdminStatus>
                <AdminStatus>{property.verification_status}</AdminStatus>
              </div>
              {property.publication_status === "pending_review" ? (
                <Link href={"/admin/reviews?queue=properties&record=" + encodeURIComponent(property.id)} className="admin-row-action mt-3">Open publication review</Link>
              ) : null}
              {property.publication_status === "published" ? (
                <div className="mt-4 space-y-2">
                  {isPublic ? <Link href={"/properties/" + encodeURIComponent(property.slug)} className="admin-row-action">View public listing</Link> : null}
                  <div><button type="button" disabled aria-describedby="unpublishing-dependency" className="admin-row-action">Disable listing</button></div>
                  <p id="unpublishing-dependency" className="text-sm leading-6 text-[var(--muted)]">Disabling a published listing requires an agency unpublish operation in the database.</p>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}
      </div>
    );
  }

  const { properties, hasMore } = await getAdminPropertyRegister();

  return (
    <div className="admin-page">
      <AdminPageHeading title="Property register">
        Find accommodation by institution, area or provider and check its publication and verification states.
      </AdminPageHeading>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin/reviews?queue=properties" className="admin-row-action">Open listing reviews</Link>
        <Link href="/admin/reviews?queue=providers" className="admin-row-action">Verify providers</Link>
      </div>
      {hasMore ? <p className="mt-3 text-sm text-[var(--muted)]">The register shows the first 1,000 properties by name. Filters apply to these records.</p> : null}
      <AdminRecordTable
        label="Property register"
        columns={["Property", "Institution", "Provider", "Publication", "Verification", "Actions"]}
        searchLabel="Search property, area, institution or provider"
        filters={Object.entries(propertyStateLabels).map(([value, label]) => ({ value, label }))}
        empty="There are no properties in the register."
        records={properties.map((property) => {
          const institution = property.universities?.name ?? "Unavailable";
          const owner = property.providers?.display_name ?? "Unnamed provider";
          return {
            id: property.id,
            title: property.name,
            status: property.publication_status,
            searchable: [property.name, property.area, institution, owner].join(" "),
            cells: [
              <span key="property">{property.name}<small>{property.area}</small></span>,
              institution,
              <span key="provider">{owner}<small className="capitalize">{property.providers ? [property.providers.provider_type, property.providers.verification_status].map((value) => value.replaceAll("_", " ")).join(" / ") : ""}</small></span>,
              <AdminStatus key="publication" tone={property.publication_status === "published" ? "positive" : property.publication_status === "pending_review" ? "pending" : "neutral"}>
                {propertyStateLabels[property.publication_status]}
              </AdminStatus>,
              <AdminStatus key="verification">{property.verification_status}</AdminStatus>,
              <span key="actions" className="flex flex-wrap gap-1">
                <Link href={"/admin/properties?property=" + encodeURIComponent(property.id)} className="admin-row-action">Open property<span className="sr-only"> {property.name}</span></Link>
                <Link href={"/admin/inventory?propertyId=" + encodeURIComponent(property.id) + "#rooms"} className="admin-row-action">Rooms<span className="sr-only"> for {property.name}</span></Link>
              </span>,
            ],
          };
        })}
      />
    </div>
  );
}

export default function AdminPropertiesPage(props: AdminRegisterPageProps) {
  return (
    <AdminWorkspaceNav current="properties">
      <Suspense fallback={<div className="admin-page" role="status">Loading property register…</div>}>
        <PropertyRegister {...props} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
