import { requireAdmin } from "@/lib/data/admin";
import { ledgerRows, ledgerCsv, type Transaction } from "@/lib/data/financial-ledger";
import { logExport, recordFailure } from "@/lib/admin/audit";
export async function GET(request: Request) {
  const actor = await requireAdmin("/admin/payments/ledger");
  const filters = Object.fromEntries(new URL(request.url).searchParams);
  const rows: Transaction[] = [];
  try {
    while (true) {
      const page = await ledgerRows(filters, rows.length, 500);
      rows.push(...page);
      if (page.length < 500) break;
    }
    await logExport(actor.email, "ledger", filters, rows.length);
    return new Response(ledgerCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="financial-transactions.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    await recordFailure(actor.email, "export", "financial_transactions");
    return new Response("Export unavailable", { status: 503 });
  }
}
