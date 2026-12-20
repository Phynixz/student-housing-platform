import Link from "next/link";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminPropertyScope, { propertyScope } from "@/components/admin/AdminPropertyScope";
import { Suspense } from "react";
import { updateInspectionStatus } from "@/app/admin/inspections/actions";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { requireAdmin } from "@/lib/data/admin";
import { isSupabaseSecretKeyConfigured, supabaseSecretRest } from "@/lib/supabase/secret-rest";

type Request = {
  id: string;
  status: string;
  preferred_date: string;
  contact_phone: string;
  occupant_group_size: string;
  note: string | null;
  updated_at: string;
  properties: {
    id: string;
    name: string;
    area: string;
    providers: { id: string; display_name: string; profiles: { phone: string | null } | null } | null;
  } | null;
  room_types: { name: string } | null;
};

async function InspectionQueue({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string; message?: string; error?: string }>;
}) {
  const staff = await requireAdmin("/admin/inspections");
  if (!isSupabaseSecretKeyConfigured()) return <AdminDataUnavailable section="Inspections" />;
  const query = await searchParams;
  const propertyId = propertyScope(query.propertyId);
  const scope = propertyId ? "&property_id=eq." + propertyId : "";
  let open: Request[];
  let history: Request[];
  try {
    const fields =
      "id,status,preferred_date,contact_phone,occupant_group_size,note,updated_at,properties(id,name,area,providers(id,display_name,profiles(phone))),room_types(name)";
    [open, history] = await Promise.all([
      supabaseSecretRest<Request[]>(
        `inspection_requests?status=in.(requested,confirmed)&select=${fields}&order=created_at.asc&limit=200${scope}`,
      ),
      supabaseSecretRest<Request[]>(
        `inspection_requests?status=in.(completed,cancelled,declined)&select=${fields}&order=updated_at.desc&limit=200${scope}`,
      ),
    ]);
  } catch (error) {
    console.error("Inspection queue could not be loaded.", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return <AdminDataUnavailable section="Inspections" />;
  }
  function card(item: Request) {
    const provider = item.properties?.providers;
    const phone = provider?.profiles?.phone;
    const options =
      item.status === "requested"
        ? [
            ["confirmed", "Confirm request"],
            ["declined", "Decline"],
          ]
        : item.status === "confirmed"
          ? [
              ["completed", "Mark completed"],
              ["declined", "Decline"],
            ]
          : [];
    return (
      <article
        key={item.id}
        className="rounded-3xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              {item.properties?.area ?? "Property"}
            </p>
            <h3 className="mt-1 text-xl font-bold text-[var(--forest)]">
              {item.properties?.name ?? "Property unavailable"}
            </h3>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {item.room_types?.name ?? "Room type not specified"}
            </p>
          </div>
          <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
            {item.status}
          </span>
        </div>
        <dl className="mt-5 grid gap-4 rounded-2xl bg-[var(--paper)] p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[var(--muted)]">Preferred date</dt>
            <dd className="mt-1 font-semibold">{item.preferred_date}</dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">Student phone</dt>
            <dd className="mt-1 font-semibold">
              <a href={`tel:${item.contact_phone.replace(/[^+\d]/g, "")}`} className="underline">
                {item.contact_phone}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-[var(--muted)]">People staying</dt>
            <dd className="mt-1 font-semibold">{item.occupant_group_size}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
          {staff.role !== "support" && item.properties && (
            <Link className="underline" href={"/admin/properties?property=" + item.properties.id}>
              View property
            </Link>
          )}
          {provider && staff.role !== "support" ? (
            <Link className="underline" href={"/admin/clients?record=" + provider.id}>
              Landlord / provider · {provider.display_name}
            </Link>
          ) : (
            (provider?.display_name ?? "Provider unavailable")
          )}
          {phone ? (
            <a className="underline" href={"tel:" + phone.replace(/[^+\d]/g, "")}>
              {phone}
            </a>
          ) : (
            "Provider phone unavailable"
          )}
        </div>
        {item.note ? (
          <p className="mt-4 whitespace-pre-wrap break-words text-sm text-[var(--muted)]">
            <strong>Student note:</strong> {item.note}
          </p>
        ) : null}
        {options.length ? (
          <div className="mt-5 flex flex-wrap gap-3">
            {options.map(([value, label]) => (
              <form key={value} action={updateInspectionStatus}>
                <input type="hidden" name="requestId" value={item.id} />
                <input type="hidden" name="previousStatus" value={item.status} />
                <input type="hidden" name="updatedAt" value={item.updated_at} />
                <input type="hidden" name="status" value={value} />
                <ActionSubmitButton
                  confirmMessage={
                    value === "declined"
                      ? "Decline this inspection request? The student and landlord will receive an in-app notification. No email or SMS will be sent."
                      : undefined
                  }
                  pendingText="Saving…"
                  className="rounded-xl border border-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--cream)]"
                >
                  {label}
                </ActionSubmitButton>
              </form>
            ))}
          </div>
        ) : null}
      </article>
    );
  }
  function queue(title: string, items: Request[], statuses: string[]) {
    return (
      <section className="mt-8">
        <h2 className="text-xl font-bold text-[var(--forest)]">
          {title} ({items.length}
          {items.length === 200 ? "+" : ""})
        </h2>
        <AdminRecordTable
          label={title}
          columns={["Property", "Student phone", "Preferred date", "Status"]}
          searchLabel="Search property, area or phone"
          empty="No inspections in this queue."
          filters={statuses.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))}
          records={items.map((item) => {
            const property = item.properties;
            const phones = [item.contact_phone, property?.providers?.profiles?.phone ?? ""];
            return {
              id: item.id,
              title: property?.name ?? "Property unavailable",
              status: item.status,
              searchable: [
                property?.name,
                property?.area,
                ...phones,
                ...phones.map((phone) => phone.replace(/\D/g, "")),
              ].join(" "),
              cells: [property?.name ?? "Unavailable", item.contact_phone, item.preferred_date, item.status],
              detail: card(item),
            };
          })}
        />
      </section>
    );
  }
  return (
    <div className="admin-page">
      <AdminPageHeading title="Inspection requests">
        Contact the student to agree arrangements before confirming. Open a request for landlord details and
        actions.
      </AdminPageHeading>
      <AdminActionFeedback message={query.message} error={query.error} />
      <AdminPropertyScope id={propertyId} label="Inspections" reset="/admin/inspections" />
      {queue("Open requests", open, ["requested", "confirmed"])}
      {queue("Recent history", history, ["completed", "cancelled", "declined"])}
      <p className="mt-6 text-xs text-[var(--muted)]">
        Search covers up to 200 open and 200 recent closed requests. Status changes appear in the student and
        provider dashboards.
      </p>
    </div>
  );
}

export default function InspectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ propertyId?: string; message?: string; error?: string }>;
}) {
  return (
    <AdminWorkspaceNav current="inspections">
      <Suspense
        fallback={
          <p role="status" className="p-8">
            Loading inspections…
          </p>
        }
      >
        <InspectionQueue searchParams={searchParams} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
