import "server-only";
import { headers, cookies } from "next/headers";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function auditHeaders(actor: string, reason?: string) {
  const incoming = await headers();
  const token = (await cookies()).get("student-housing-admin-session")?.value;
  // Only accept the address header explicitly configured for an overwriting trusted proxy.
  const ip = process.env.AGENCY_TRUSTED_IP_HEADER
    ? incoming.get(process.env.AGENCY_TRUSTED_IP_HEADER)?.trim()
    : undefined;
  const ua = incoming.get("user-agent") ?? "";
  const browser = ua.match(/(?:Edg|Firefox|Chrome|Version)\/\d+/i)?.[0] ?? "other";
  const device = /mobile|android/i.test(ua) ? "mobile" : "desktop";
  return {
    "x-agency-actor": actor,
    "x-agency-device": browser + " " + device,
    ...(token ? { "x-agency-session": createHash("sha256").update(token).digest("hex").slice(0, 24) } : {}),
    ...(ip && isIP(ip) ? { "x-agency-ip": ip } : {}),
    ...(reason ? { "x-agency-reason": Buffer.from(reason.trim().slice(0, 500)).toString("base64") } : {}),
  };
}

export async function recordActivity(
  actor: string,
  action: string,
  entity: string,
  id: string,
  result: "success" | "failure",
  reason?: string,
  detail?: string,
) {
  const metadata = await auditHeaders(actor, reason);
  const insert = (outcome: { result: string } | { detail: string }) =>
    supabaseSecretRest("audit_events", {
      method: "POST",
      headers: metadata,
      body: JSON.stringify({ actor, action, entity, record_id: id, detail, ...outcome }),
    });
  try {
    await insert({ result });
  } catch (error) {
    // Before 202612210001, PostgREST rejects the result column before inserting.
    // Require a successful insert using the existing detail column in that case.
    if (!(
      error instanceof Error &&
      error.message.includes("PGRST204") &&
      error.message.includes("'result' column of 'audit_events'")
    ))
      throw error;
    await insert({ detail: detail ?? (reason ? result + " - " + reason.slice(0, 500) : result) });
  }
}

export async function recordFailure(
  actor: string,
  action: string,
  entity: string,
  id = "unknown",
  reason = "Operation failed",
) {
  try {
    await recordActivity(actor, action, entity, id, "failure", reason);
  } catch {
    console.error("Could not persist failed staff action.", { action, entity });
  }
}

// Additional telemetry is best effort. Alert operators without logging submitted fields.
export async function observe(...event: Parameters<typeof recordActivity>) {
  try {
    await recordActivity(...event);
    return true;
  } catch {
    console.error("Audit event unavailable", { action: event[1], entity: event[2], result: event[4] });
    return false;
  }
}

export async function logExport(
  email: string,
  section: string,
  filters: Record<string, string>,
  rows?: number,
) {
  const safe = Object.fromEntries(
    Object.entries(filters)
      .filter(
        ([k, v]) =>
          v &&
          [
            "section",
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
            "report",
            "kind",
            "status",
            "provider_id",
            "mode",
            "id",
          ].includes(k),
      )
      .map(([k, v]) => [
        k,
        /(?:bearer\s|password|secret|access_token|refresh_token|sk_(?:test|live)_|eyJ[\w-]+\.)/i.test(v)
          ? "[redacted]"
          : v.slice(0, 200),
      ]),
  );
  return observe(
    email,
    "export",
    section === "ledger" ? "financial_transactions" : "reports",
    section,
    "success",
    undefined,
    JSON.stringify({ section, format: "CSV", filters: safe, rows }),
  );
}

export async function accountEvent(action: string, success: boolean, userId?: string, email?: string) {
  const id =
    userId ?? (email ? createHash("sha256").update(email.trim().toLowerCase()).digest("hex") : "unknown");
  await observe(userId ?? "anonymous", action, "account_security", id, success ? "success" : "failure");
}
