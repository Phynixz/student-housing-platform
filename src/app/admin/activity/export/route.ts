import { requireAdmin } from "@/lib/data/admin";
import { logExport, recordFailure } from "@/lib/admin/audit";
import { centre, activities, activityFields, csvLine, nextCursor, selection } from "@/lib/data/activity";

export async function GET(request: Request) {
  const staff = await requireAdmin(centre);
  let filters;
  try {
    filters = selection(Object.fromEntries(new URL(request.url).searchParams));
  } catch {
    await recordFailure(staff.email, "export", "reports", "audit", "Invalid filters");
    return new Response("Invalid filters", { status: 400 });
  }
  const section = "audit/" + filters.section;
  const fail = () => recordFailure(staff.email, "export", "reports", section, "Export interrupted");
  const size = 200;
  let page;
  try {
    page = await activities(filters, null, size);
  } catch {
    await fail();
    return new Response("Audit export unavailable", { status: 503 });
  }
  const logged = await logExport(staff.email, section, filters);
  const encoder = new TextEncoder();
  let rows = page;
  let first = true;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!first) rows = await activities(filters, nextCursor(rows[rows.length - 1]), size);
        const head = first ? activityFields.join(",") + "\r\n" : "";
        controller.enqueue(encoder.encode(head + rows.map(csvLine).join("")));
        first = false;
        if (rows.length < size) controller.close();
      } catch {
        await fail();
        controller.error(new Error("Export interrupted"));
      }
    },
    async cancel() {
      await fail();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="audit-' + filters.section + '.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Audit-Status": logged ? "recorded" : "unavailable",
    },
  });
}
