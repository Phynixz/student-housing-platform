import DirectorySearch from "@/components/admin/DirectorySearch";
import { directory, type DirectoryQuery } from "@/lib/data/admin-directory";
import Link from "next/link";
import { Suspense } from "react";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { getAdminClients } from "@/lib/data/admin-clients";
import { requireAdmin } from "@/lib/data/admin";
import { isSupabaseSecretKeyConfigured, supabaseSecretRest } from "@/lib/supabase/secret-rest";

async function ClientDirectory({ searchParams }: { searchParams: Promise<DirectoryQuery> }) {
  await requireAdmin("/admin/clients");
  if (!isSupabaseSecretKeyConfigured()) return <AdminDataUnavailable section="Clients" />;
  const params = await searchParams;
  const tabs = (
    <nav className="mt-4 flex gap-3">
      <Link className="admin-row-action" href="/admin/clients">
        Providers
      </Link>
      <Link className="admin-row-action" href="/admin/clients?tab=students">
        Students
      </Link>
    </nav>
  );
  if (params.tab === "students") {
    const results = await directory<{
      id: string;
      full_name: string | null;
      created_at: string;
      universities: { name: string } | null;
    }>("students", params, "id,full_name,created_at,universities(name)");
    const bookings = results.rows.length
      ? await supabaseSecretRest<
          {
            id: string;
            student_user_id: string;
            property: string;
            room_code: string;
            session: string;
            status: string;
          }[]
        >(
          "stay_directory?select=id,student_user_id,property,room_code,session,status&student_user_id=in.(" +
            results.rows.map((row) => row.id).join(",") +
            ")&order=session_starts_on.desc",
        )
      : [];
    return (
      <div className="admin-page">
        <AdminPageHeading title="Students">
          Find student accounts by name. Private documents and contact details are excluded.
        </AdminPageHeading>
        {tabs}
        <DirectorySearch results={results} label="Student name" students />
        <AdminRecordTable
          label="Students"
          columns={["Student", "Institution", "Joined", "Applications"]}
          empty="No matching students."
          records={results.rows.map((row) => ({
            id: row.id,
            title: row.full_name || "Unnamed student",
            detail: (
              <div>
                <h3 className="font-semibold">Booking history</h3>
                {bookings.some((b) => b.student_user_id === row.id) ? (
                  bookings
                    .filter((b) => b.student_user_id === row.id)
                    .map((b) => (
                      <p key={b.id}>
                        {b.property} · {b.room_code} · {b.session} · {b.status.replaceAll("_", " ")}
                      </p>
                    ))
                ) : (
                  <p>No bookings.</p>
                )}
              </div>
            ),
            cells: [
              row.full_name || "Unnamed student",
              row.universities?.name || "Not selected",
              row.created_at.slice(0, 10),
              <Link
                key="applications"
                className="admin-row-action"
                href={"/admin/applications?student=" + row.id}
              >
                Open applications
              </Link>,
            ],
          }))}
        />
      </div>
    );
  }
  const results = await getAdminClients(params);
  const clients = results.rows;
  return (
    <div className="admin-page">
      <AdminPageHeading title="Clients">
        Find a landlord, agent or property manager and see their properties and verification status in one
        place.
      </AdminPageHeading>
      {tabs}
      <DirectorySearch results={results} label="Search provider name or phone" />
      <div className="mt-5">
        <AdminRecordTable
          workspace
          selectedRecord={params.record}
          label="Clients"
          columns={["Client", "Contact", "Verification", "Properties"]}
          empty="No matching providers."
          workspaceLabels={{ open: "Open client", back: "Back to clients" }}
          records={clients.map((client) => {
            const name = client.display_name || client.profiles?.full_name || "Unnamed client";
            const properties = client.properties ?? [];
            return {
              id: client.id,
              title: name,
              searchable: [name, client.profiles?.full_name, client.profiles?.phone]
                .filter(Boolean)
                .join(" "),
              cells: [
                <span key="name">
                  {name}
                  <small className="capitalize">{client.provider_type.replaceAll("_", " ")}</small>
                </span>,
                client.profiles?.phone || "Not provided",
                <AdminStatus key="status">{client.verification_status}</AdminStatus>,
                String(properties.length),
              ],
              detail: (
                <div className="space-y-5">
                  <section className="admin-review-evidence-section">
                    <h3>Account details</h3>
                    <dl className="admin-review-definition">
                      <div>
                        <dt>Contact name</dt>
                        <dd>{client.profiles?.full_name || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Phone</dt>
                        <dd>{client.profiles?.phone || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt>Account type</dt>
                        <dd className="capitalize">{client.provider_type.replaceAll("_", " ")}</dd>
                      </div>
                      <div>
                        <dt>Verification</dt>
                        <dd>
                          <AdminStatus>{client.verification_status}</AdminStatus>
                        </dd>
                      </div>
                    </dl>
                    {client.verification_status === "pending" ||
                    client.verification_status === "unverified" ? (
                      <Link
                        className="admin-row-action mt-4"
                        href={"/admin/reviews?queue=providers&record=" + encodeURIComponent(client.id)}
                      >
                        Review verification
                      </Link>
                    ) : null}
                  </section>
                  <section className="admin-review-evidence-section">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3>
                        Properties <span className="text-sm text-[var(--muted)]">({properties.length})</span>
                      </h3>
                      <Link className="admin-row-action" href="/admin/properties">
                        Property register
                      </Link>
                    </div>
                    {properties.length ? (
                      <ul className="mt-3 divide-y divide-[var(--border)]">
                        {properties.map((property) => (
                          <li
                            key={property.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div>
                              <p className="font-semibold">{property.name}</p>
                              <p className="text-sm text-[var(--muted)]">
                                {property.area} · {property.publication_status.replaceAll("_", " ")} ·{" "}
                                {property.verification_status}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Link
                                className="admin-row-action"
                                href={"/admin/properties?property=" + encodeURIComponent(property.id)}
                              >
                                Open property
                              </Link>
                              <Link
                                className="admin-row-action"
                                href={
                                  "/admin/reviews?queue=property-details&propertyId=" +
                                  encodeURIComponent(property.id)
                                }
                              >
                                Review updates
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="admin-review-empty">No properties have been added to this account.</p>
                    )}
                  </section>
                </div>
              ),
            };
          })}
        />
      </div>
    </div>
  );
}

export default function ClientsPage(props: { searchParams: Promise<DirectoryQuery> }) {
  return (
    <AdminWorkspaceNav current="clients">
      <Suspense
        fallback={
          <div className="admin-page" role="status">
            Loading clients…
          </div>
        }
      >
        <ClientDirectory {...props} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
