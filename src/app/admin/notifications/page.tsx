import Link from "next/link";
import { revalidatePath } from "next/cache";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import { canAccess, type StaffRole } from "@/lib/admin/permissions";
import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";
import { agencyLink, type AgencyNotice } from "@/lib/notification-links";

const path = "/admin/notifications";
const queues = (role: StaffRole) =>
  ["properties", "operations", "applications", "inspections", "reviews", "payments", "activity"]
    .filter((key) => canAccess(role, "/admin/" + key))
    .join(",");
async function mark(form: FormData) {
  "use server";
  const staff = await requireAdmin(path);
  const id = String(form.get("id"));
  if (!/^\d+$/.test(id)) return;
  const rows = await adminRest<unknown[]>(
    "agency_notifications?select=id&id=eq." + id + "&queue=in.(" + queues(staff.role) + ")",
  );
  if (!rows.length) return;
  if (form.get("state") === "unread") {
    await adminRest(
      "agency_acknowledgments?notification_id=eq." + id + "&staff=eq." + encodeURIComponent(staff.email),
      { method: "DELETE", auditId: id },
    );
  } else {
    await adminRest("agency_acknowledgments", {
      method: "POST",
      prefer: "resolution=ignore-duplicates",
      body: JSON.stringify({ notification_id: id, staff: staff.email }),
    });
  }
  revalidatePath(path);
}
type Props = { searchParams: Promise<{ filter?: string; before?: string }> };
async function Inbox({ searchParams }: Props) {
  const staff = await requireAdmin(path);
  const { filter, before } = await searchParams;
  const mode = filter === "all" || filter === "read" ? filter : "unread";
  const query = new URLSearchParams({
    select: "id,summary,record_id,topic,property_id,queue,created_at,agency_acknowledgments(staff)",
    "agency_acknowledgments.staff": "eq." + staff.email,
    queue: "in.(" + queues(staff.role) + ")",
    order: "id.desc",
    limit: "51",
  });
  if (mode !== "all") query.set("agency_acknowledgments", mode === "read" ? "not.is.null" : "is.null");
  if (before && /^\d+$/.test(before)) query.set("id", "lt." + before);
  const rows = await adminRest<AgencyNotice[]>("agency_notifications?" + query);
  return (
    <div className="admin-page">
      <AdminPageHeading title="Notifications">
        Read status is personal to {staff.email}. Opening a record leaves the case unchanged.
      </AdminPageHeading>
      <nav className="my-4 flex gap-3">
        {["unread", "read", "all"].map((f) => (
          <Link
            key={f}
            href={path + "?filter=" + f}
            aria-current={mode === f ? "page" : undefined}
            className={
              "rounded-lg border px-4 py-2 text-sm font-semibold capitalize " +
              (mode === f ? "bg-slate-900 text-white" : "")
            }
          >
            {f}
          </Link>
        ))}
      </nav>
      <div className="admin-card divide-y">
        {!rows.length && <p className="p-5">No matching notifications.</p>}
        {rows.slice(0, 50).map((row) => {
          const href = agencyLink(row, staff.role);
          const read = row.agency_acknowledgments.length > 0;
          return (
            <form
              action={mark}
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
            >
              <input type="hidden" name="id" value={row.id} />
              <div className="min-w-0 flex-1 basis-60 break-words">
                <p className="mb-1 text-xs">
                  {read ? "Read" : "Unread"} ·{" "}
                  <time dateTime={row.created_at}>
                    {new Date(row.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                  </time>
                </p>
                {href ? (
                  <Link prefetch={false} className="font-semibold underline underline-offset-4" href={href}>
                    {row.summary}
                  </Link>
                ) : (
                  row.summary
                )}
              </div>
              <button name="state" value={read ? "unread" : "read"} className="admin-row-action">
                {read ? "Mark unread" : "Mark read"}
              </button>
            </form>
          );
        })}
      </div>
      {rows.length > 50 && (
        <Link className="admin-row-action" href={path + "?filter=" + mode + "&before=" + rows[49].id}>
          Older notifications
        </Link>
      )}
    </div>
  );
}
export default function Notifications(props: Props) {
  return (
    <AdminWorkspaceNav current="notifications">
      <Inbox {...props} />
    </AdminWorkspaceNav>
  );
}
