import { Suspense } from "react";
import { updateInspectionStatus } from "@/app/admin/inspections/actions";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { requireAdmin } from "@/lib/data/admin";
import { isSupabaseSecretKeyConfigured, supabaseSecretRest } from "@/lib/supabase/secret-rest";

type Request = { id: string; status: string; preferred_date: string; contact_phone: string; occupant_group_size: string; note: string | null; updated_at: string; properties: { name: string; area: string } | null; room_types: { name: string } | null };

async function InspectionQueue({ searchParams }: { searchParams: Promise<{ message?: string; error?: string }> }) {
  await requireAdmin("/admin/inspections");
  if (!isSupabaseSecretKeyConfigured()) return <AdminDataUnavailable section="Inspections" />;
  const query = await searchParams;
  let open: Request[];
  let history: Request[];
  try {
    const fields = "id,status,preferred_date,contact_phone,occupant_group_size,note,updated_at,properties(name,area),room_types(name)";
    [open, history] = await Promise.all([
      supabaseSecretRest<Request[]>(`inspection_requests?status=in.(requested,confirmed)&select=${fields}&order=created_at.asc&limit=200`),
      supabaseSecretRest<Request[]>(`inspection_requests?status=in.(completed,cancelled,declined)&select=${fields}&order=updated_at.desc&limit=200`),
    ]);
  } catch (error) {
    console.error("Inspection queue could not be loaded.", { reason: error instanceof Error ? error.name : "unknown" });
    return <AdminDataUnavailable section="Inspections" />;
  }
  function card(item: Request) {
    const options = item.status === "requested" ? [["confirmed", "Confirm request"], ["declined", "Decline"]] : item.status === "confirmed" ? [["completed", "Mark completed"], ["declined", "Decline"]] : [];
    return <article key={item.id} className="rounded-3xl border border-[var(--border)] bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">{item.properties?.area ?? "Property"}</p><h3 className="mt-1 text-xl font-bold text-[var(--forest)]">{item.properties?.name ?? "Property unavailable"}</h3><p className="mt-1 text-sm text-[var(--muted)]">{item.room_types?.name ?? "Room type not specified"}</p></div><span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">{item.status}</span></div>
      <dl className="mt-5 grid gap-4 rounded-2xl bg-[var(--paper)] p-4 text-sm sm:grid-cols-3"><div><dt className="text-[var(--muted)]">Preferred date</dt><dd className="mt-1 font-semibold">{item.preferred_date}</dd></div><div><dt className="text-[var(--muted)]">Phone</dt><dd className="mt-1 font-semibold"><a href={`tel:${item.contact_phone.replace(/[^+\d]/g, "")}`} className="underline">{item.contact_phone}</a></dd></div><div><dt className="text-[var(--muted)]">People staying</dt><dd className="mt-1 font-semibold">{item.occupant_group_size}</dd></div></dl>
      {item.note ? <p className="mt-4 whitespace-pre-wrap break-words text-sm text-[var(--muted)]"><strong>Student note:</strong> {item.note}</p> : null}
      {options.length ? <div className="mt-5 flex flex-wrap gap-3">{options.map(([value, label]) => <form key={value} action={updateInspectionStatus}><input type="hidden" name="requestId" value={item.id} /><input type="hidden" name="previousStatus" value={item.status} /><input type="hidden" name="updatedAt" value={item.updated_at} /><input type="hidden" name="status" value={value} /><ActionSubmitButton pendingText="Saving…" className="rounded-xl border border-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--cream)]">{label}</ActionSubmitButton></form>)}</div> : null}
    </article>;
  }
  return <div className="admin-page"><AdminPageHeading title="Inspection requests">Coordinate visits with students and keep landlords informed. Contact the student to agree the arrangements before confirming.</AdminPageHeading><AdminActionFeedback message={query.message} error={query.error} /><section className="mt-8"><h2 className="text-xl font-bold text-[var(--forest)]">Open requests <span className="text-sm text-[var(--muted)]">({open.length}{open.length === 200 ? "+" : ""})</span></h2><div className="mt-4 grid gap-4">{open.length ? open.map(card) : <p className="rounded-2xl border border-[var(--border)] bg-white p-6 text-sm text-[var(--muted)]">No open inspection requests.</p>}</div></section><section className="mt-10"><h2 className="text-xl font-bold text-[var(--forest)]">Recent history</h2><div className="mt-4 grid gap-4">{history.length ? history.map(card) : <p className="text-sm text-[var(--muted)]">No completed or closed requests yet.</p>}</div></section><p className="mt-6 text-xs text-[var(--muted)]">Showing up to 200 open requests and 200 recent closed requests. Updating a status does not send a message automatically.</p></div>;
}

export default function InspectionsPage({ searchParams }: { searchParams: Promise<{ message?: string; error?: string }> }) {
  return <AdminWorkspaceNav current="inspections"><Suspense fallback={<p role="status" className="p-8">Loading inspections…</p>}><InspectionQueue searchParams={searchParams} /></Suspense></AdminWorkspaceNav>;
}
