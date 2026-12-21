import "server-only";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import { uuid } from "@/lib/data/financial-ledger";

export const centre = "/admin/activity";
export const sections = {
  overview: "Overview",
  staff: "Admin & staff activity",
  finance: "Financial audit trail",
  security: "Security & access logs",
  system: "System activity",
} as const;
export type Area = keyof typeof sections;
export type Params = Record<string, string | string[] | undefined>;
export type Selection = Record<string, string> & { section: Area };
type Values = Record<string, string | number | boolean | null>;
export type Activity = {
  event_id: string;
  created_at: string;
  source: string;
  actor: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  origin: string;
  action: string;
  category: string;
  entity: string;
  record_id: string;
  result: string;
  severity: string;
  state: string | null;
  booking_id: string | null;
  transaction_id: string | null;
  property_id: string | null;
  reference: string | null;
  reason: string | null;
  detail: string | null;
  ip_address: string | null;
  device: string | null;
  session_tag: string | null;
  previous_value: Values | null;
  new_value: Values | null;
  payment: Values | null;
};
export type Summary = {
  total: number;
  staff: number;
  finance: number;
  failed: number;
  critical: number;
  frequent: { action: string; volume: number }[];
  recent: Record<"staff" | "finance" | "security" | "critical", Activity[]>;
};
export type Cursor = { at: string; id: string };
export const filterKeys = [
  "q",
  "from",
  "to",
  "actor_id",
  "role",
  "category",
  "action",
  "entity",
  "record",
  "reference",
  "transaction_id",
  "booking_id",
  "property_id",
  "result",
  "severity",
  "event",
];
export const pageSize = 40;
export function selection(raw: Params): Selection {
  const section = raw.section ?? (raw.record ? "staff" : "overview");
  if (typeof section !== "string" || !Object.hasOwn(sections, section)) throw Error("Invalid section");
  const f: Selection = { section: section as Area };
  for (const k of filterKeys) {
    const v = raw[k];
    if (!v) continue;
    if (typeof v !== "string" || v.length > 200 || Array.from(v).some((c) => c.charCodeAt(0) < 32))
      throw Error("Invalid filter");
    const value = v.trim();
    if (!value) continue;
    if (k.endsWith("_id") && !uuid.test(value)) throw Error("Invalid identifier");
    if (k === "from" || k === "to") {
      if (
        !/^\d{4}-\d\d-\d\d$/.test(value) ||
        !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value
      )
        throw Error("Invalid date");
    }
    f[k] = value;
  }
  if (f.from && f.to && f.from > f.to) throw Error("Invalid date range");
  return f;
}
export function cursor(raw: Params): Cursor | null {
  if (!raw.after && !raw.last) return null;
  if (
    typeof raw.after !== "string" ||
    typeof raw.last !== "string" ||
    !/^[alwj]\/[0-9a-f-]{1,36}$/.test(raw.last) ||
    !/^\d{4}-\d\d-\d\dT/.test(raw.after) ||
    !Number.isFinite(Date.parse(raw.after))
  )
    throw Error("Invalid cursor");
  return { at: raw.after, id: raw.last };
}
export function nextCursor(r: Activity): Cursor {
  return { at: r.created_at, id: r.event_id };
}
export function href(f: Record<string, string>) {
  return centre + "?" + new URLSearchParams(f);
}
async function read<T>(filters: Selection, limit: number, after: Cursor | null, summary: boolean) {
  const staff = await requireAdmin(centre);
  return supabaseSecretRest<T>("rpc/audit_centre", {
    headers: { "x-agency-actor": staff.email },
    method: "POST",
    body: JSON.stringify({ p_filters: filters, p_limit: limit, p_cursor: after, p_summary: summary }),
  });
}
export function overview(filters: Selection) {
  return read<Summary>(filters, 1, null, true);
}
export function activities(filters: Selection, after: Cursor | null = null, limit = pageSize + 1) {
  return read<Activity[]>(filters, limit, after, false);
}
export async function actorOptions() {
  await requireAdmin(centre);
  return adminRest<{ id: string; email: string; full_name: string; role: string }[]>(
    "agency_staff?select=id,email,full_name,role&order=role,full_name",
  );
}
export const activityFields: (keyof Activity)[] = [
  "event_id",
  "created_at",
  "source",
  "origin",
  "actor",
  "actor_name",
  "actor_id",
  "actor_role",
  "action",
  "category",
  "entity",
  "record_id",
  "reference",
  "booking_id",
  "transaction_id",
  "property_id",
  "result",
  "severity",
  "state",
  "reason",
  "detail",
  "previous_value",
  "new_value",
  "payment",
  "ip_address",
  "device",
  "session_tag",
];
export function csvLine(row: Activity) {
  return (
    activityFields
      .map((k) => {
        const value = row[k];
        const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
        const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
        return '"' + safe.replaceAll('"', '""') + '"';
      })
      .join(",") + "\r\n"
  );
}

// During rollout, keep the existing audit log readable. Only a missing RPC
// permits this path. Never retry a denied read or substitute a partial CSV.
export function missingCentre(error: unknown) {
  return (
    error instanceof Error && error.message.includes("PGRST202") && error.message.includes("audit_centre")
  );
}
export async function recentHistory(filters: Selection, limit = 40): Promise<Activity[]> {
  await requireAdmin(centre);
  if (Object.keys(filters).some((k) => !["section", "record", "event"].includes(k))) return [];
  const query = new URLSearchParams({
    select: "id,created_at,actor,action,entity,record_id,detail",
    order: "id.desc",
    limit: String(limit),
  });
  if (filters.event) {
    if (!/^a\/\d+$/.test(filters.event)) return [];
    query.set("id", "eq." + filters.event.slice(2));
  }
  if (filters.record) query.set("record_id", "eq." + filters.record);
  if (filters.section === "staff" && !filters.record) query.set("actor", "like.*@*");
  if (filters.section === "finance")
    query.set(
      "entity",
      "in.(agency_payment_terms,financial_cases,provider_ledger,exact_room_checkouts,payment_retries,provider_payment_accounts,tenant_booking_payment_attempts)",
    );
  if (filters.section === "security")
    query.set("entity", "in.(agency_staff,account_security,staff_login,workspace)");
  if (filters.section === "system") query.set("actor", "in.(system,service,bootstrap,scheduler,paystack)");
  type Old = Pick<Activity, "created_at" | "actor" | "action" | "entity" | "record_id" | "detail"> & {
    id: number;
  };
  const rows = await adminRest<Old[]>("audit_events?" + query);
  return rows.map((row) => ({
    ...row,
    event_id: "a/" + row.id,
    source: "audit",
    actor_id: null,
    actor_name: null,
    actor_role: null,
    origin: row.actor.includes("@")
      ? "staff"
      : row.actor === "anonymous"
        ? "anonymous"
        : ["service", "system", "bootstrap", "scheduler", "paystack"].includes(row.actor)
          ? "system"
          : "account",
    category: "audit",
    result: row.detail?.startsWith("failure") ? "failure" : row.detail === "success" ? "success" : "unknown",
    severity: "unavailable",
    state: null,
    booking_id: null,
    transaction_id: null,
    property_id: null,
    reference: null,
    reason: null,
    ip_address: null,
    device: null,
    session_tag: null,
    previous_value: null,
    new_value: null,
    payment: null,
  }));
}
