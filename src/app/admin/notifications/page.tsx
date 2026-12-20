import Link from "next/link";
import { revalidatePath } from "next/cache";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import { canAccess, type StaffRole } from "@/lib/admin/permissions";
import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

const queues = (role: StaffRole) =>
  ["properties", "operations", "applications", "inspections", "reviews", "payments"]
    .filter((key) => canAccess(role, "/admin/" + key))
    .join(",");

async function acknowledge(form: FormData) {
  "use server";
  const staff = await requireAdmin("/admin/notifications");
  const id = String(form.get("id"));
  if (!/^\d+$/.test(id)) return;
  const rows = await supabaseSecretRest<unknown[]>(
    "agency_notifications?select=id&id=eq." + id + "&queue=in.(" + queues(staff.role) + ")",
  );
  if (rows.length)
    await adminRest("agency_acknowledgments", {
      method: "POST",
      prefer: "resolution=ignore-duplicates",
      body: JSON.stringify({ notification_id: id, staff: staff.email }),
    });
  revalidatePath("/admin/notifications");
}

async function Inbox() {
  const staff = await requireAdmin("/admin/notifications");
  const rows = await supabaseSecretRest<{ id: number; summary: string; queue: string; created_at: string }[]>(
    "agency_notifications?select=id,summary,queue,created_at,agency_acknowledgments()&agency_acknowledgments.staff=eq." +
      encodeURIComponent(staff.email) +
      "&agency_acknowledgments=is.null&queue=in.(" +
      queues(staff.role) +
      ")&order=id.desc&limit=100",
  );
  return (
    <div className="admin-page">
      <AdminPageHeading title="Notifications">
        Latest 100 unacknowledged events for {staff.email}. Acknowledging clears your notice and leaves the
        case unchanged.
      </AdminPageHeading>
      <div className="admin-card mt-4 divide-y">
        {rows.length ? (
          rows.map((row) => (
            <form
              action={acknowledge}
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
            >
              <input type="hidden" name="id" value={row.id} />
              <Link className="font-semibold capitalize underline" href={"/admin/" + row.queue}>
                {row.summary}
              </Link>
              <time>{new Date(row.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}</time>
              <button className="admin-row-action">Acknowledge</button>
            </form>
          ))
        ) : (
          <p className="p-5">No outstanding notices.</p>
        )}
      </div>
    </div>
  );
}
export default function Notifications() {
  return (
    <AdminWorkspaceNav current="notifications">
      <Inbox />
    </AdminWorkspaceNav>
  );
}
