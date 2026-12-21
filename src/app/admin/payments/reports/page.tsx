import Link from "next/link";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import FinancialOverview from "@/components/admin/FinancialOverview";
import { requireAdmin } from "@/lib/data/admin";
import { selection, reports, reportRows, money, type Row } from "@/lib/data/finance-reports";
import type { Filters } from "@/lib/data/financial-ledger";

const path = "/admin/payments/reports";
type Props = { searchParams: Promise<Filters> };
function value(c: string, r: Row) {
  if (r[c] == null) return "—";
  if (c.endsWith("_kobo")) return money(r[c]);
  if (c.endsWith("_bps")) return Number(r[c]) / 100 + "%";
  if (c.endsWith("_at")) return new Date(String(r[c])).toLocaleString("en-GB", { timeZone: "Africa/Lagos" });
  return String(r[c]);
}
async function Content({ searchParams }: Props) {
  await requireAdmin("/admin/payments");
  const raw = await searchParams;
  let s;
  try {
    s = selection(raw);
  } catch {
    return (
      <p>
        Invalid report filters. Unpaid cases appear in the refunds report only.{" "}
        <Link href={path}>Reset filters</Link>
      </p>
    );
  }
  const page = /^[1-9]\d{0,5}$/.test(raw.page ?? "") ? Number(raw.page) : 1;
  const rows = await reportRows(s, (page - 1) * 50);
  const columns = reports[s.report];
  const url = path + "?" + new URLSearchParams(s);
  return (
    <div className="admin-page min-w-0">
      <Link className="admin-row-action" href="/admin/payments">
        ← Payments
      </Link>
      <h1 className="mt-4 text-2xl font-bold">Financial reports</h1>
      <p className="mt-2 text-sm">
        Filter by checkout or case creation date in Lagos. CSV amounts are in kobo and rates are in basis
        points.
      </p>
      <form className="my-5 flex flex-wrap items-end gap-3 text-sm [&_input]:block [&_input]:rounded [&_input]:border [&_input]:p-2 [&_select]:block [&_select]:rounded [&_select]:border [&_select]:p-2">
        <label>
          Report
          <select className="capitalize" name="report" defaultValue={s.report}>
            {Object.keys(reports).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mode
          <select name="mode" defaultValue={s.mode}>
            <option value="test">Test</option>
            <option value="live">Live history</option>
            <option value="unpaid">Unpaid cancellations</option>
          </select>
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={s.from} />
        </label>
        <label>
          Through
          <input type="date" name="to" defaultValue={s.to} />
        </label>
        <label>
          Property ID
          <input name="property_id" defaultValue={s.property_id} placeholder="All properties" />
        </label>
        <button className="admin-row-action">Apply filters</button>
      </form>
      {!["refunds", "disputes"].includes(s.report) && <FinancialOverview filters={s} />}
      <section className="admin-section min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="capitalize">
            {s.report} · {s.mode}
          </h2>
          <a className="admin-row-action" href={path + "/export?" + new URLSearchParams(s)}>
            Download all matching rows (CSV)
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th className="px-3 py-3 capitalize bg-slate-50" key={c}>
                    {c.replace(/_(kobo|bps)$/, "").replaceAll("_", " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map((r) => (
                <tr key={String(r.id ?? r.reference)} className="border-t">
                  {columns.map((c) => (
                    <td className="px-3 py-3 tabular-nums" key={c}>
                      {c === "reference" && r.reference ? (
                        <Link
                          className="underline"
                          href={"/admin/payments/ledger?reference=" + encodeURIComponent(String(r.reference))}
                        >
                          {r.reference}
                        </Link>
                      ) : (
                        value(c, r)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="py-5">No matching records.</p>}
        <div className="mt-4 flex gap-4 text-sm">
          {page > 1 && <Link href={url + "&page=" + (page - 1)}>Previous</Link>}Page {page}
          {rows.length > 50 && <Link href={url + "&page=" + (page + 1)}>Next</Link>}
        </div>
      </section>
    </div>
  );
}
export default function Page(props: Props) {
  return (
    <AdminWorkspaceNav current="payments">
      <Content {...props} />
    </AdminWorkspaceNav>
  );
}
