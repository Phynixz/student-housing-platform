import { agencyReport } from "@/lib/data/agency-reports";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";

function csvCell(value: string) {
  const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export async function GET(request: Request) {
  const staff = await requireAdmin("/admin/reports");
  if (staff.role !== "owner") return new Response(null, { status: 403 });
  const report = new URL(request.url).searchParams.get("report");
  if (report !== "occupancy" && report !== "performance") return new Response(null, { status: 400 });
  const { columns, rows } = await agencyReport(report === "occupancy");
  await adminRest("audit_events", {
    method: "POST",
    body: JSON.stringify({
      actor: staff.email,
      action: "export",
      entity: "reports",
      record_id: report,
      detail: String(rows.length) + " rows",
    }),
  });
  return new Response([columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=" + report + ".csv",
      "Cache-Control": "private, no-store",
    },
  });
}
