import Link from "next/link";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

type Props = { searchParams: Promise<{ before?: string; record?: string }> };
async function Activity({ searchParams }: Props) {
  await requireAdmin("/admin/activity");
  const { before, record } = await searchParams;
  const filter = typeof record === "string" && /^[a-z0-9_-]{1,100}$/i.test(record) ? record : "";
  const rows = await supabaseSecretRest<
    {
      id: number;
      actor: string;
      action: string;
      entity: string;
      record_id: string;
      detail: string;
      created_at: string;
    }[]
  >(
    "audit_events?select=id,actor,action,entity,record_id,detail,created_at&order=id.desc&limit=101" +
      (before && /^\d+$/.test(before) ? "&id=lt." + before : "") +
      (filter ? "&record_id=eq." + filter : ""),
  );
  return (
    <div className="admin-page">
      <AdminPageHeading title="Audit trail">
        Agency, customer and system events recorded since activation. Search the current batch or enter a
        record ID to find its history.
      </AdminPageHeading>
      <form className="my-4 flex flex-wrap gap-2">
        <input
          name="record"
          placeholder="Exact record ID"
          aria-label="Exact record ID"
          defaultValue={filter}
          className="rounded border bg-white p-2"
        />
        <button className="admin-row-action">Find history</button>
        <Link className="admin-row-action" href="/admin/activity">
          Latest
        </Link>
        {rows.length > 100 && (
          <Link
            className="admin-row-action"
            href={"/admin/activity?before=" + rows[99].id + "&record=" + filter}
          >
            Older events
          </Link>
        )}
      </form>
      <AdminRecordTable
        key={filter + before}
        label="Events"
        searchLabel="Search these 100 events"
        columns={["Time (Lagos)", "Actor", "Record", "Action", "Detail"]}
        empty="No recorded events."
        records={rows.slice(0, 100).map((row) => ({
          id: String(row.id),
          title: row.entity,
          searchable: Object.values(row).join(" "),
          cells: [
            new Date(row.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }),
            row.actor,
            row.entity,
            row.action,
            row.detail || "",
          ],
          detail: (
            <p className="break-words">
              {row.record_id} · {row.detail}
            </p>
          ),
        }))}
      />
    </div>
  );
}
export default function Audit(props: Props) {
  return (
    <AdminWorkspaceNav current="activity">
      <Activity {...props} />
    </AdminWorkspaceNav>
  );
}
