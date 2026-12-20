import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import { agencyReport } from "@/lib/data/agency-reports";
import { requireAdmin } from "@/lib/data/admin";

async function Reports() {
  const staff = await requireAdmin("/admin/reports");
  const reports = await Promise.all([agencyReport(false), agencyReport(true)]);
  return (
    <div className="admin-page">
      <AdminPageHeading title="Reports">
        Property totals cover all recorded sessions. Review hours run from the latest submission to decision
        or now. Missing historical dates are left blank.
      </AdminPageHeading>
      {reports.map(({ columns, rows }, index) => {
        const title = index ? "Session occupancy" : "Property performance";
        return (
          <section key={title} className="admin-section">
            <h2>{title}</h2>
            {index === 1 && (
              <p className="admin-section-description">
                Overlapping claims count once per slot. Free capacity is subject to session booking rules.
              </p>
            )}
            {staff.role === "owner" && (
              <a
                className="admin-row-action"
                href={"/admin/reports/export?report=" + (index ? "occupancy" : "performance")}
              >
                Download aggregate CSV
              </a>
            )}
            <AdminRecordTable
              label={title}
              columns={columns}
              searchLabel="Search report"
              empty="No records."
              records={rows.map((cells, i) => ({
                id: String(i),
                title: cells[0],
                cells,
                searchable: cells.join(" "),
              }))}
            />
          </section>
        );
      })}
    </div>
  );
}
export default function Page() {
  return (
    <AdminWorkspaceNav current="reports">
      <Reports />
    </AdminWorkspaceNav>
  );
}
