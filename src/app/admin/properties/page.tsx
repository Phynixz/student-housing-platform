import AgencyIntake from "@/components/admin/AgencyIntake";
import PropertyOperations from "@/components/admin/PropertyOperations";
import DirectorySearch from "@/components/admin/DirectorySearch";
import type { DirectoryQuery } from "@/lib/data/admin-directory";
import Link from "next/link";
import { Suspense } from "react";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPropertyEvidence from "@/components/admin/AdminPropertyEvidence";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { disableListing, updatePropertyDescription } from "@/app/admin/properties/actions";
import { getAdminPropertyEvidence, requireAdmin } from "@/lib/data/admin";
import { getAdminPropertyRegister, propertyStateLabels } from "@/lib/data/admin-property-register";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminRegisterPageProps {
  searchParams: Promise<DirectoryQuery & { property?: string; message?: string; error?: string }>;
}

async function PropertyRegister({ searchParams }: AdminRegisterPageProps) {
  const staff = await requireAdmin("/admin/properties");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Property register" />;
  }

  const { property: selectedId, message, error } = await searchParams;
  if (typeof selectedId === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(selectedId)) {
    const property = await getAdminPropertyEvidence(selectedId);
    const isPublic =
      property?.publication_status === "published" &&
      property.verification_status === "verified" &&
      property.room_types.length > 0;
    return (
      <div className="admin-page">
        <Link href="/admin/properties" className="admin-row-action mb-4">
          Back to register
        </Link>
        <AdminPageHeading title={property?.name ?? "Property unavailable"}>
          {property
            ? "Inspect the recorded property information and listing status."
            : "Return to the property register to find this record."}
        </AdminPageHeading>
        <AdminActionFeedback message={message} error={error} />
        {property ? (
          <>
            <div className="admin-listing-evidence mt-5">
              <AdminPropertyEvidence showPayments={staff?.role === "owner"} property={property} />
              <section className="admin-review-evidence-section self-start">
                <h3>Listing controls</h3>
                <form
                  action={updatePropertyDescription}
                  className="mt-4 space-y-3 border-b border-[var(--border)] pb-5"
                >
                  <input type="hidden" name="propertyId" value={property.id} />
                  <input type="hidden" name="expectedDescription" value={property.description} />
                  <label className="block text-sm font-semibold" htmlFor="agency-description">
                    Listing description
                  </label>
                  <textarea
                    id="agency-description"
                    name="description"
                    maxLength={4000}
                    rows={6}
                    defaultValue={property.description}
                    className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm"
                  />
                  <p className="text-sm text-[var(--muted)]">
                    Optional. Active landlord drafts or reviews must be resolved before an agency edit can be
                    saved.
                  </p>
                  <ActionSubmitButton pendingText="Saving description…" className="admin-row-action">
                    Save description
                  </ActionSubmitButton>
                </form>
                <div className="mt-2 flex flex-wrap gap-2">
                  <AdminStatus>{property.publication_status.replaceAll("_", " ")}</AdminStatus>
                  <AdminStatus>{property.verification_status}</AdminStatus>
                </div>
                {property.publication_status === "pending_review" ? (
                  <Link
                    href={"/admin/reviews?queue=properties&record=" + encodeURIComponent(property.id)}
                    className="admin-row-action mt-3"
                  >
                    Open publication review
                  </Link>
                ) : null}
                {property.publication_status === "published" ? (
                  <div className="mt-4 space-y-2">
                    {isPublic ? (
                      <Link
                        href={"/properties/" + encodeURIComponent(property.slug)}
                        className="admin-row-action"
                      >
                        View public listing
                      </Link>
                    ) : null}
                    <details className="rounded-lg border border-red-200 p-3">
                      <summary className="cursor-pointer font-semibold text-red-800">Disable listing</summary>
                      <form action={disableListing} className="mt-3 grid gap-3 text-sm">
                        <input type="hidden" name="propertyId" value={property.id} />
                        <input type="hidden" name="version" value={property.updated_at} />
                        <p>
                          Archiving hides the listing and stops new holds. Existing bookings remain in place.
                          This workspace cannot restore archived listings.
                        </p>
                        <label>
                          Internal reason
                          <textarea
                            name="reason"
                            maxLength={1000}
                            required
                            className="mt-1 w-full rounded border p-2"
                          />
                        </label>
                        <label>
                          <input type="checkbox" name="confirmed" required /> Archive {property.name}
                        </label>
                        <ActionSubmitButton
                          className="rounded bg-red-800 px-3 py-2 text-white"
                          pendingText="Archiving..."
                        >
                          Confirm disabling
                        </ActionSubmitButton>
                      </form>
                    </details>
                  </div>
                ) : null}
              </section>
            </div>
            <PropertyOperations property={property.id} />
          </>
        ) : null}
      </div>
    );
  }

  const results = await getAdminPropertyRegister(await searchParams);
  const properties = results.rows;

  return (
    <div className="admin-page">
      <AdminPageHeading title="Property register">
        Find accommodation by institution, area or provider and check its publication and verification states.
      </AdminPageHeading>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin/reviews?queue=properties" className="admin-row-action">
          Open listing reviews
        </Link>
        <Link href="/admin/reviews?queue=providers" className="admin-row-action">
          Verify providers
        </Link>
      </div>
      <AdminActionFeedback message={message} error={error} />
      <AgencyIntake />
      <PropertyOperations />
      <DirectorySearch
        results={results}
        label="Search property, area, institution or provider"
        states={propertyStateLabels}
      />
      <AdminRecordTable
        label="Property register"
        columns={["Property", "Institution", "Provider", "Publication", "Verification", "Actions"]}
        empty="No matching properties."
        records={properties.map((property) => {
          const institution = property.universities?.name ?? "Unavailable";
          const owner = property.providers?.display_name ?? "Unnamed provider";
          return {
            id: property.id,
            title: property.name,
            status: property.publication_status,
            searchable: [property.name, property.area, institution, owner].join(" "),
            cells: [
              <span key="property">
                {property.name}
                <small>{property.area}</small>
              </span>,
              institution,
              <span key="provider">
                {owner}
                <small className="capitalize">
                  {property.providers
                    ? [property.providers.provider_type, property.providers.verification_status]
                        .map((value) => value.replaceAll("_", " "))
                        .join(" / ")
                    : ""}
                </small>
              </span>,
              <AdminStatus
                key="publication"
                tone={
                  property.publication_status === "published"
                    ? "positive"
                    : property.publication_status === "pending_review"
                      ? "pending"
                      : "neutral"
                }
              >
                {propertyStateLabels[property.publication_status]}
              </AdminStatus>,
              <AdminStatus key="verification">{property.verification_status}</AdminStatus>,
              <span key="actions" className="flex flex-wrap gap-1">
                <Link
                  href={"/admin/properties?property=" + encodeURIComponent(property.id)}
                  className="admin-row-action"
                >
                  Open property<span className="sr-only"> {property.name}</span>
                </Link>
                <Link
                  href={"/admin/inventory?propertyId=" + encodeURIComponent(property.id) + "#rooms"}
                  className="admin-row-action"
                >
                  Rooms<span className="sr-only"> for {property.name}</span>
                </Link>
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
      <Suspense
        fallback={
          <div className="admin-page" role="status">
            Loading property register…
          </div>
        }
      >
        <PropertyRegister {...props} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
