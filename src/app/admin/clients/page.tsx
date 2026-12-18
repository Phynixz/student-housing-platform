import Link from "next/link";
import { Suspense } from "react";

import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { getAdminClients } from "@/lib/data/admin-clients";
import { requireAdmin } from "@/lib/data/admin";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

async function ClientDirectory({ searchParams }: { searchParams: Promise<{ record?: string }> }) {
  await requireAdmin("/admin/clients");
  if (!isSupabaseSecretKeyConfigured()) return <AdminDataUnavailable section="Clients" />;
  const [{ clients, hasMore }, params] = await Promise.all([getAdminClients(), searchParams]);
  return <div className="admin-page">
    <AdminPageHeading title="Clients">Find a landlord, agent or property manager and see their properties and verification status in one place.</AdminPageHeading>
    <p className="mt-4 text-sm text-[var(--muted)]">This directory includes provider accounts after landlord onboarding. Student accounts are managed separately.</p>
    {hasMore ? <p className="mt-2 text-sm text-amber-900">Showing the most recent 1,000 provider accounts. Search applies to these records.</p> : null}
    <div className="mt-5">
      <AdminRecordTable workspace selectedRecord={params.record} label="Clients" columns={["Client", "Contact", "Verification", "Properties"]}
        searchLabel="Search client name or phone" empty="No provider accounts yet." workspaceLabels={{ open: "Open client", back: "Back to clients" }}
        records={clients.map((client) => {
          const name = client.display_name || client.profiles?.full_name || "Unnamed client";
          const properties = client.properties ?? [];
          return { id: client.id, title: name, searchable: [name, client.profiles?.full_name, client.profiles?.phone].filter(Boolean).join(" "),
            cells: [<span key="name">{name}<small className="capitalize">{client.provider_type.replaceAll("_", " ")}</small></span>, client.profiles?.phone || "Not provided", <AdminStatus key="status">{client.verification_status}</AdminStatus>, String(properties.length)],
            detail: <div className="space-y-5">
              <section className="admin-review-evidence-section">
                <h3>Account details</h3>
                <dl className="admin-review-definition">
                  <div><dt>Contact name</dt><dd>{client.profiles?.full_name || "Not provided"}</dd></div>
                  <div><dt>Phone</dt><dd>{client.profiles?.phone || "Not provided"}</dd></div>
                  <div><dt>Account type</dt><dd className="capitalize">{client.provider_type.replaceAll("_", " ")}</dd></div>
                  <div><dt>Verification</dt><dd><AdminStatus>{client.verification_status}</AdminStatus></dd></div>
                </dl>
                {client.verification_status === "pending" || client.verification_status === "unverified" ? <Link className="admin-row-action mt-4" href={"/admin/reviews?queue=providers&record=" + encodeURIComponent(client.id)}>Review verification</Link> : null}
              </section>
              <section className="admin-review-evidence-section">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3>Properties <span className="text-sm text-[var(--muted)]">({properties.length})</span></h3><Link className="admin-row-action" href="/admin/properties">Property register</Link></div>
                {properties.length ? <ul className="mt-3 divide-y divide-[var(--border)]">{properties.map((property) => <li key={property.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><p className="font-semibold">{property.name}</p><p className="text-sm text-[var(--muted)]">{property.area} · {property.publication_status.replaceAll("_", " ")} · {property.verification_status}</p></div>
                  <div className="flex flex-wrap gap-2"><Link className="admin-row-action" href={"/admin/properties?property=" + encodeURIComponent(property.id)}>Open property</Link><Link className="admin-row-action" href={"/admin/reviews?queue=property-details&propertyId=" + encodeURIComponent(property.id)}>Review updates</Link></div>
                </li>)}</ul> : <p className="admin-review-empty">No properties have been added to this account.</p>}
              </section>
            </div> };
        })} />
    </div>
  </div>;
}

export default function ClientsPage(props: { searchParams: Promise<{ record?: string }> }) {
  return <AdminWorkspaceNav current="clients"><Suspense fallback={<div className="admin-page" role="status">Loading clients…</div>}><ClientDirectory {...props} /></Suspense></AdminWorkspaceNav>;
}
