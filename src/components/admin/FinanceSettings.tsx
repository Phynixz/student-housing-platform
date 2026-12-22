import { configureFinances } from "@/app/admin/payments/finance-actions";
import { adminRest } from "@/lib/admin/rest";

type Revision = {
  revision: number;
  rate_bps: number;
  reason: string;
  changed_by: string;
  created_at: string;
};
type Band = Revision & {
  band_id: string;
  effective_on: string;
  min_kobo: number;
  max_kobo: number | null;
  enabled: boolean;
};
type Reserve = Revision & { terms: string };
const field = "block w-full mt-1 p-2 rounded border bg-white";
const limits = (b: Band) =>
  "₦" +
  (b.min_kobo / 100).toLocaleString("en-NG") +
  (b.max_kobo === null ? " and above" : " to below ₦" + (b.max_kobo / 100).toLocaleString("en-NG"));
function Reason() {
  return (
    <label>
      Reason for change
      <input name="reason" className={field} minLength={5} maxLength={500} required />
    </label>
  );
}
function BandEditor({ band: b, today }: { band?: Band; today: string }) {
  return (
    <details className="border-t py-3">
      <summary className="cursor-pointer font-semibold">
        {b ? (
          <>
            Edit {limits(b)} · {b.rate_bps / 100}% · {b.enabled ? "Enabled" : "Disabled"} from{" "}
            {b.effective_on}
          </>
        ) : (
          "+ Create a band"
        )}
      </summary>
      <form action={configureFinances} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <input type="hidden" name="kind" value="band" />
        <input type="hidden" name="revision" value={b?.revision ?? ""} />
        <label>
          Minimum rent (₦)
          <input
            name="min"
            type="number"
            min="0"
            step="0.01"
            defaultValue={b && b.min_kobo / 100}
            required
            className={field}
          />
        </label>
        <label>
          Below (₦, blank for unlimited)
          <input
            name="max"
            type="number"
            min="0.01"
            step="0.01"
            defaultValue={b?.max_kobo ? b.max_kobo / 100 : ""}
            className={field}
          />
        </label>
        <label>
          Percentage
          <input
            name="rate"
            type="number"
            min="0.01"
            max="100"
            step="0.01"
            defaultValue={b && b.rate_bps / 100}
            required
            className={field}
          />
        </label>
        <label>
          Effective in Lagos
          <input
            name="effective"
            type="date"
            min={today}
            defaultValue={b && b.effective_on > today ? b.effective_on : today}
            required
            className={field}
          />
        </label>
        <label>
          Availability
          <select name="enabled" defaultValue={String(b?.enabled ?? true)} className={field}>
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </select>
        </label>
        <Reason />
        <button className="admin-row-action justify-self-start">Save band</button>
      </form>
    </details>
  );
}
async function history<T>(table: string) {
  const rows: T[] = [];
  for (;;) {
    const batch = await adminRest<T[]>(table + "?order=revision.desc&limit=200&offset=" + rows.length);
    rows.push(...batch);
    if (batch.length < 200) return rows;
  }
}
export default async function FinanceSettings({ owner }: { owner: boolean }) {
  const [bands, reserves, current] = await Promise.all([
    history<Band>("commission_bands"),
    history<Reserve>("reserve_terms"),
    adminRest<Band[]>("current_commission_bands?enabled=is.true&order=min_kobo"),
  ]);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Lagos" }).format(new Date());
  const latest = [...new Map([...bands].reverse().map((b) => [b.band_id, b])).values()].sort(
    (a, b) => a.min_kobo - b.min_kobo,
  );
  const reserve = reserves[0];
  return (
    <details open className="text-sm" id="configuration">
      <summary className="font-bold cursor-pointer text-base">
        Commission bands and maintenance reserve
      </summary>
      <p className="my-3">
        Students pay the De Crown Service Fee on annual rent only. Landlords keep rent and required property
        charges. De Crown pays Paystack. Gaps pause new quotes. Saved quotes retain their original amounts.
      </p>
      <h3 className="font-semibold">Active today</h3>
      <dl className="my-3 grid grid-cols-[1fr_auto] gap-2">
        {current.map((b) => (
          <div key={b.revision} className="contents">
            <dt>{limits(b)}</dt>
            <dd className="font-bold">{b.rate_bps / 100}%</dd>
          </div>
        ))}
      </dl>
      {owner && (
        <>
          {latest.map((b) => (
            <BandEditor key={b.revision} band={b} today={today} />
          ))}
          <BandEditor today={today} />
        </>
      )}
      <h3 className="font-semibold my-3">Optional maintenance reserve · Coming Soon</h3>
      <p>Display only. No deductions, transfers or obligations.</p>
      {owner && reserve ? (
        <form key={reserve.revision} action={configureFinances} className="mt-2 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="kind" value="reserve" />
          <input type="hidden" name="revision" value={reserve.revision} />
          <label>
            Proposed percentage
            <input
              type="number"
              name="rate"
              required
              min="0"
              max="100"
              step="0.01"
              defaultValue={reserve.rate_bps / 100}
              className={field}
            />
          </label>
          <Reason />
          <label className="sm:col-span-2">
            Terms shown to landlords
            <textarea
              name="terms"
              defaultValue={reserve.terms}
              minLength={5}
              maxLength={1500}
              className={field}
              required
            />
          </label>
          <button className="admin-row-action justify-self-start">Save display terms</button>
        </form>
      ) : (
        reserve && (
          <p>
            {reserve.rate_bps / 100}% · {reserve.terms}
          </p>
        )
      )}
      <details className="mt-4">
        <summary className="cursor-pointer">Configuration history and scheduled changes</summary>
        {[...bands, ...reserves]
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((r) => (
            <p key={("terms" in r ? "r" : "b") + r.revision} className="border-t py-2">
              {"terms" in r
                ? "Reserve · " + r.terms
                : limits(r) + " · " + (r.enabled ? "Enabled" : "Disabled") + " from " + r.effective_on}{" "}
              · {r.rate_bps / 100}% · {r.reason} · {r.changed_by} ·{" "}
              {r.created_at.slice(0, 16).replace("T", " ")} UTC
            </p>
          ))}
      </details>
    </details>
  );
}
