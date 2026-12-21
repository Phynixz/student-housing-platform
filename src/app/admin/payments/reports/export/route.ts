import { download, reportRows, selection, type Row } from "@/lib/data/finance-reports";
import { requireAdmin } from "@/lib/data/admin";
import { logExport, recordFailure } from "@/lib/admin/audit";
export async function GET(request: Request) {
  const actor = await requireAdmin("/admin/payments");
  let s;
  try {
    s = selection(Object.fromEntries(new URL(request.url).searchParams));
  } catch {
    await recordFailure(actor.email, "export", "finance_reports");
    return new Response("Invalid filters", { status: 400 });
  }
  try {
    const rows: Row[] = [];
    for (;;) {
      const batch = await reportRows(s, rows.length, 250);
      rows.push(...batch);
      if (batch.length < 250) break;
    }
    await logExport(actor.email, "payments/" + s.report, s, rows.length);
    return download(rows, s.report);
  } catch {
    await recordFailure(actor.email, "export", "finance_reports");
    return new Response("Export unavailable", { status: 503 });
  }
}
