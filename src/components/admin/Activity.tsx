import Link from "next/link";
import {
  activities,
  missingCentre,
  recentHistory,
  actorOptions,
  centre,
  cursor,
  href,
  overview,
  pageSize,
  sections,
  selection,
  type Activity,
  type Params,
  type Area,
  type Selection,
  type Summary,
} from "@/lib/data/activity";
import { requireAdmin } from "@/lib/data/admin";
import "./activity.css";

function words(s: string) {
  const label = s.replaceAll("_", " ").replaceAll(".", " ").replaceAll("-", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}
function label(r: Activity) {
  const names: Record<string, string> = {
    login: "Sign in",
    logout: "Sign out",
    band_revised: "Commission band revised",
    draft_terms: "Payment terms drafted",
    configure_paystack: "Paystack account changed",
    suspended_login: "Suspended account sign-in",
    access_denied: "Access denied",
    chargeback: "Payment dispute",
    commission: "Commission calculated",
    service_fee: "De Crown service fee",
    processing_charge: "Paystack charge",
    export: "CSV export",
    allocation_insert: "Room allocated",
    booking_expired: "Reservation expired",
  };
  if (["insert", "update", "delete"].includes(r.action))
    return words(r.entity) + " · " + { insert: "created", update: "updated", delete: "deleted" }[r.action];
  return names[r.action] ?? words(r.action);
}
const date = (time: string, kind: "day" | "time" | "full") =>
  new Date(time).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    ...(kind !== "time" ? { dateStyle: "medium" as const } : {}),
    ...(kind !== "day" ? { timeStyle: kind === "full" ? ("medium" as const) : ("short" as const) } : {}),
  });
function who(r: Activity) {
  if (r.origin === "unknown") return "Unattributed";
  if (r.origin === "system")
    return r.actor === "paystack" ? "Paystack" : r.actor === "scheduler" ? "Scheduler" : "System";
  if (r.origin === "anonymous") return "Unauthenticated";
  return r.actor_name ?? (r.origin === "account" ? "Account " + r.actor.slice(0, 8) : r.actor);
}
function val(key: string, v: unknown) {
  if (v == null) return "—";
  if (typeof v === "number" && key.endsWith("_kobo"))
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(v / 100);
  if (key.endsWith("_bps") && typeof v === "number") return v / 100 + "%";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
const title = (key: string) => words(key.replace(/_(kobo|bps)$/, ""));
function Matrix({ values }: { values: Record<string, unknown> }) {
  return (
    <dl className="ac-facts">
      {Object.entries(values).map(([key, value]) => (
        <div key={key}>
          <dt>{title(key)}</dt>
          <dd>{val(key, value)}</dd>
        </div>
      ))}
    </dl>
  );
}
function Evidence({ r }: { r: Activity }) {
  const keys = Array.from(
    new Set([...Object.keys(r.previous_value ?? {}), ...Object.keys(r.new_value ?? {})]),
  );
  const ref = r.reference;
  return (
    <div className="ac-evidence">
      <section>
        <h3>Event details</h3>
        <Matrix
          values={{
            time: date(r.created_at, "full") + " WAT",
            event: r.event_id,
            source: words(r.source),
            category: words(r.category),
            severity: words(r.severity),
            result: words(r.result),
            resource: r.entity,
            record_id: r.record_id,
            property_id: r.property_id,
            booking_id: r.booking_id,
            transaction_id: r.transaction_id,
            reference: ref,
            status: r.state,
          }}
        />
      </section>
      <section>
        <h3>Identity and context</h3>
        <Matrix
          values={{
            actor: who(r),
            identity: r.origin === "unknown" ? null : r.actor,
            account_id: r.actor_id,
            role_at_the_time: r.actor_role,
            origin: words(r.origin),
            ip_address: r.ip_address,
            device: r.device,
            session_tag: r.session_tag,
          }}
        />
        {r.reason && <p className="ac-note">{r.reason}</p>}
        {r.detail && r.detail !== r.reason && <p className="ac-note">{r.detail}</p>}
      </section>
      {keys.length > 0 && (
        <section className="ac-wide">
          <h3>{r.previous_value ? "Recorded changes" : "Recorded values"}</h3>
          <table className="ac-changes">
            <thead>
              <tr>
                <th>Field</th>
                {r.previous_value && <th>Before</th>}
                <th>{r.previous_value ? "After" : "Value"}</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k} data-changed={!!r.previous_value && r.previous_value[k] !== r.new_value?.[k]}>
                  <th>{title(k)}</th>
                  {r.previous_value && <td>{val(k, r.previous_value[k])}</td>}
                  <td>{val(k, r.new_value?.[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {r.payment && (
        <section className="ac-wide">
          <h3>Payment and settlement</h3>
          <p>Amounts reflect the recorded evidence. A dash means no value was recorded.</p>
          <Matrix values={r.payment} />
        </section>
      )}
      <div className="ac-links ac-wide">
        {ref && (
          <Link href={href({ section: "finance", reference: ref })}>
            Financial trail for this reference →
          </Link>
        )}
        {ref && (
          <Link href={"/admin/payments/ledger?reference=" + encodeURIComponent(ref)}>Open ledger →</Link>
        )}
        {!ref && r.transaction_id && (
          <Link href={"/admin/payments/ledger?id=" + r.transaction_id}>Open ledger entry →</Link>
        )}
        {r.booking_id && (
          <Link href={href({ section: "overview", booking_id: r.booking_id })}>Booking history →</Link>
        )}
        {r.actor_id && <Link href={href({ section: "staff", actor_id: r.actor_id })}>Staff history →</Link>}
        <Link href={href({ section: "overview", record: r.record_id })}>Resource history →</Link>
      </div>
    </div>
  );
}
function Badge({ r }: { r: Activity }) {
  const value = r.state && r.state !== r.result ? r.state : r.result;
  return (
    <span
      className="ac-badge"
      data-tone={r.result === "failure" ? "failure" : r.severity === "critical" ? "attention" : r.result}
    >
      {words(value)}
    </span>
  );
}
function Entries({ rows, open }: { rows: Activity[]; open: boolean }) {
  return (
    <div className="ac-list">
      <div className="ac-line ac-head">
        <span>Time · WAT</span>
        <span>Actor</span>
        <span>Activity</span>
        <span>Resource / reference</span>
        <span>Outcome</span>
        <span />
      </div>
      {rows.map((r, i) => {
        const day = date(r.created_at, "day");
        const group = i === 0 || day !== date(rows[i - 1].created_at, "day");
        return (
          <div key={r.event_id}>
            {group && <h2 className="ac-day">{day}</h2>}
            <details className="ac-entry" open={open}>
              <summary className="ac-line">
                <time dateTime={r.created_at}>{date(r.created_at, "time")}</time>
                <span className="ac-person">
                  <span className="ac-mark" data-origin={r.origin} aria-hidden>
                    {r.origin === "system" ? "⚙" : who(r).slice(0, 1).toUpperCase()}
                  </span>
                  <span>
                    <b>{who(r)}</b>
                    <small>{words(r.actor_role ?? r.origin)}</small>
                  </span>
                </span>
                <span className="ac-action">
                  <b>{label(r)}</b>
                  <small data-severity={r.severity}>
                    {words(r.category)}
                    {r.severity !== "info" && r.severity !== "unavailable" && " · " + words(r.severity)}
                  </small>
                </span>
                <span className="ac-target">
                  <b>{words(r.entity)}</b>
                  <small title={r.reference ?? r.record_id}>{r.reference ?? r.record_id}</small>
                </span>
                <Badge r={r} />
                <span className="ac-chevron" aria-hidden>
                  ›
                </span>
              </summary>
              <Evidence r={r} />
            </details>
          </div>
        );
      })}
    </div>
  );
}

const groups = {
  staff: "Recent activity",
  finance: "Recent financial events",
  security: "Important security events",
  critical: "High-priority events",
};
function Recent({
  group,
  rows,
  range = {},
  compact = false,
}: {
  group: keyof typeof groups;
  rows: Activity[];
  range?: Record<string, string>;
  compact?: boolean;
}) {
  const section = group === "critical" ? "overview" : group;
  const link = href({ ...range, section, ...(group === "critical" ? { severity: "critical" } : {}) });
  return (
    <section className="ac-panel">
      <header>
        <h2>{groups[group]}</h2>
        <Link href={link} aria-label={"View all " + groups[group].toLowerCase()}>
          View all →
        </Link>
      </header>
      {rows.length ? (
        rows.slice(0, compact ? 3 : 5).map((r) => (
          <Link className="ac-recent" key={r.event_id} href={href({ section, event: r.event_id })}>
            <span className="ac-pin" data-severity={r.severity} />
            <span>
              <b>{label(r)}</b>
              <small>
                {who(r)} · {r.reference ?? words(r.entity)}
              </small>
            </span>
            <time dateTime={r.created_at}>
              {date(r.created_at, "day").slice(0, 6)} · {date(r.created_at, "time")}
            </time>
          </Link>
        ))
      ) : (
        <p className="ac-blank">No matching events in this period.</p>
      )}
    </section>
  );
}
export async function DashboardActivity() {
  await requireAdmin(centre);
  const latest = (section: Area) =>
    activities({ section }, null, 3).catch((error) => {
      if (!missingCentre(error)) throw error;
      return recentHistory({ section }, 3);
    });
  const data = await Promise.all([latest("staff"), latest("finance")]).catch(() => null);
  if (!data)
    return (
      <p className="ac-unavailable">
        Recent events are unavailable. <Link href={centre}>Open Audit &amp; Activity →</Link>
      </p>
    );
  return (
    <div className="ac ac-pair ac-compact">
      <Recent compact group="staff" rows={data[0]} />
      <Recent compact group="finance" rows={data[1]} />
    </div>
  );
}
function Snapshot({ data, f }: { data: Summary; f: Selection }) {
  const metrics = [
    ["total", "Recorded activities", {}],
    ["staff", "Staff actions", { section: "staff" }],
    ["finance", "Financial events", { section: "finance" }],
    ["failed", "Failed access", { section: "security", result: "failure" }],
    ["critical", "Critical events", { severity: "critical" }],
  ] as const;
  const range: Record<string, string> = {};
  if (f.from) range.from = f.from;
  if (f.to) range.to = f.to;
  return (
    <>
      <div className="ac-metrics">
        {metrics.map(([key, name, query]) => (
          <Link key={key} href={href({ ...range, section: "overview", ...query }) + "#events"}>
            <span>{name}</span>
            <strong>{data[key].toLocaleString("en-GB")}</strong>
          </Link>
        ))}
      </div>
      <div className="ac-pair">
        <Recent group="critical" rows={data.recent.critical} range={range} />
        <section className="ac-panel">
          <header>
            <h2>Frequent actions</h2>
          </header>
          {data.frequent.length ? (
            data.frequent.map(({ action, volume }) => (
              <Link key={action} className="ac-volume" href={href({ ...range, section: "overview", action })}>
                <span>{words(action)}</span>
                <span>
                  <i style={{ width: (volume / data.frequent[0].volume) * 100 + "%" }} />
                </span>
                <b>{volume}</b>
              </Link>
            ))
          ) : (
            <p className="ac-blank">No actions recorded in this period.</p>
          )}
        </section>
        <Recent group="staff" rows={data.recent.staff} range={range} />
        <Recent group="finance" rows={data.recent.finance} range={range} />
      </div>
      <Recent group="security" rows={data.recent.security} range={range} />
    </>
  );
}

function Controls({ f, people }: { f: Selection; people: Awaited<ReturnType<typeof actorOptions>> }) {
  const select = (key: string, name: string, values: string[]) => (
    <label>
      {name}
      <select name={key} defaultValue={f[key] ?? ""}>
        <option value="">All</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {words(v)}
          </option>
        ))}
      </select>
    </label>
  );
  const extra = Object.keys(f).filter((k) => !["section", "q", "from", "to", "event"].includes(k));
  return (
    <form className="ac-form" method="get" action={centre} key={JSON.stringify(f)}>
      <input type="hidden" name="section" value={f.section} />
      <div className="ac-search">
        <label className="ac-keyword">
          Search activity
          <input
            type="search"
            name="q"
            maxLength={200}
            defaultValue={f.q}
            placeholder="Name, action, reference or note"
          />
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={f.from} />
        </label>
        <label>
          Through
          <input type="date" name="to" defaultValue={f.to} />
        </label>
        <button className="ac-primary">Apply</button>
        <Link href={href({ section: f.section })}>Reset</Link>
      </div>
      {extra.length > 0 && (
        <div className="ac-active" aria-label="Applied filters">
          {extra.map((k) => {
            const remaining = { ...f };
            delete remaining[k];
            delete remaining.event;
            return (
              <Link href={href(remaining)} key={k} aria-label={"Remove " + title(k) + " filter"}>
                {title(k)} ·{" "}
                {k === "actor_id" ? (people.find((p) => p.id === f[k])?.full_name ?? f[k]) : f[k]} ×
              </Link>
            );
          })}
        </div>
      )}
      <details>
        <summary>More filters{extra.length > 0 ? " (" + extra.length + ")" : ""}</summary>
        <div className="ac-filters">
          <label>
            Administrator or staff
            <select name="actor_id" defaultValue={f.actor_id ?? ""}>
              <option value="">All people</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} · {p.email}
                </option>
              ))}
            </select>
          </label>
          {select("role", "Role at the time", ["owner", "manager", "finance", "support"])}
          {select("category", "Category", [
            "booking",
            "configuration",
            "data_access",
            "financial",
            "operations",
            "property",
            "security",
          ])}
          {select("result", "Result", ["success", "failure", "pending", "unknown"])}
          {select("severity", "Severity", ["critical", "warning", "info"])}
          {Object.entries({
            action: "Action type",
            entity: "Resource type",
            record: "Resource ID",
            reference: "Payment reference",
            booking_id: "Booking ID",
            transaction_id: "Transaction ID",
            property_id: "Property ID",
          }).map(([k, name]) => (
            <label key={k}>
              {name}
              <input
                maxLength={200}
                name={k}
                placeholder={
                  k === "action" ? "e.g. role_changed" : k === "entity" ? "e.g. properties" : undefined
                }
                defaultValue={f[k]}
              />
            </label>
          ))}
        </div>
      </details>
    </form>
  );
}
const notes: Record<Area, string> = {
  overview: "Monitor staff decisions, money movements and access across the agency.",
  staff: "Inspect the decisions and changes made by individual members of the agency.",
  finance: "Follow a payment from initiation to settlement and see who authorised changes.",
  security: "Review sign-ins, access changes, sensitive operations and denied requests.",
  system: "Review automated workflows, Paystack deliveries and scheduled job results.",
};
export async function Centre({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin(centre);
  const raw = await searchParams;
  let f, after;
  try {
    f = selection(raw);
    after = cursor(raw);
  } catch {
    return (
      <div className="admin-page">
        <p role="alert">
          Check the date range and use complete IDs. <Link href={centre}>Clear filters</Link>
        </p>
      </div>
    );
  }
  const summary =
    f.section === "overview" && !after && Object.keys(f).every((k) => ["section", "from", "to"].includes(k));
  const range: Record<string, string> = {};
  if (f.from) range.from = f.from;
  if (f.to) range.to = f.to;
  const [people, data, feed] = await Promise.all([
    actorOptions().catch(() => []),
    summary ? overview(f).catch(() => null) : null,
    activities(f, after)
      .then((rows) => ({ rows, legacy: false }))
      .catch(async (error: unknown) => {
        if (missingCentre(error)) return { rows: await recentHistory(f).catch(() => null), legacy: true };
        console.error("Audit read unavailable");
        return { rows: null, legacy: false };
      }),
  ]);
  const { rows, legacy } = feed;
  const last = rows?.[pageSize - 1];
  return (
    <div className="admin-page ac">
      <header className="ac-title">
        <div>
          <h1>Audit &amp; Activity</h1>
          <p>{notes[f.section]}</p>
        </div>
        {rows && !legacy && (
          <a className="ac-export" href={centre + "/export?" + new URLSearchParams(f)} download>
            <svg
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
            </svg>{" "}
            Export CSV
          </a>
        )}
      </header>
      <nav className="ac-tabs" aria-label="Audit sections">
        {Object.entries(sections).map(([key, name]) => (
          <Link
            href={href({ ...range, section: key })}
            key={key}
            aria-current={key === f.section ? "page" : undefined}
          >
            {name}
          </Link>
        ))}
      </nav>
      {legacy ? (
        <p className="ac-blank" role="status">
          Showing recent audit records only. Full history, filters, ledger details and exports require the
          pending audit migration. <Link href={centre}>Recent activity</Link>
        </p>
      ) : (
        <Controls f={f} people={people} />
      )}
      {summary && data && <Snapshot data={data} f={f} />}
      {summary && !legacy && !data && rows && (
        <p role="status" className="ac-blank">
          Summary unavailable. The event list is still available.
        </p>
      )}
      <section id="events">
        <div className="ac-heading">
          <h2>
            {f.event ? "Event inspection" : f.section === "overview" ? "All activity" : sections[f.section]}
          </h2>
          <span>Times in Lagos · WAT</span>
        </div>
        {!rows ? (
          <p role="alert" className="ac-blank">
            Activity could not be loaded. Check the audit database migration and connection.{" "}
            <a href={href(f)}>Try again</a>
          </p>
        ) : !rows.length ? (
          <p className="ac-blank">
            No events matched. <Link href={href({ section: f.section })}>Clear filters</Link>
          </p>
        ) : (
          <Entries rows={rows.slice(0, pageSize)} open={!!f.event} />
        )}
        <div className="ac-pager">
          {(after || f.event) && (
            <Link href={f.event ? href({ section: f.section }) : href(f) + "#events"}>
              ← {f.event ? "Back to section" : "Newest events"}
            </Link>
          )}
          {last && rows && rows.length > pageSize && (
            <Link href={href({ ...f, after: last.created_at, last: last.event_id }) + "#events"}>
              Older events →
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
