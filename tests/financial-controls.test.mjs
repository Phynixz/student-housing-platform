import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only")
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (specifier.startsWith("@/")) return next(file("src/" + specifier.slice(2) + ".ts"), context);
    if (["next/navigation", "next/headers"].includes(specifier)) return next(specifier + ".js", context);
    return next(specifier, context);
  },
});
const staff = { role: "owner", email: "owner@example.test" };
const id = "10000000-0000-4000-8000-000000000085";
const profile = { role: "landlord" };
const calls = [];
let auditPages = [];
mock.module("next/navigation.js", {
  namedExports: {
    redirect: (to) => {
      throw Error(to);
    },
  },
});
mock.module("next/headers.js", {
  namedExports: {
    cookies: async () => ({ get: () => ({ value: "session-secret" }) }),
    headers: async () =>
      new Headers({
        "x-agency-actor": "fake",
        "user-agent": "Chrome/144 secret",
        "x-proxy-client": "192.0.2.1",
      }),
  },
});
mock.module(file("src/lib/admin/admin-session.ts"), { namedExports: { getAdminSession: async () => staff } });
mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => ({ user: { id }, profile }) },
});
mock.module(file("src/lib/data/landlord-auth.ts"), {
  namedExports: {
    requireLandlord: async () => {
      assert.equal(profile.role, "landlord");
      return { provider: { id } };
    },
  },
});
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: {
    supabaseSecretRest: async (path, options = {}) => {
      calls.push({ path, ...options });
      if (path === "rpc/audit_centre") return auditPages.shift() ?? [];
      if (path === "agency_staff") throw Error("private database error");
      return [];
    },
  },
});
const { requestChange } = await import("../src/app/portal-actions.ts");
const { requestReview } = await import("../src/app/account/bookings/review-actions.ts");
const { requireAdmin } = await import("../src/lib/data/admin.ts");
const { adminRest } = await import("../src/lib/admin/rest.ts");
const { ledgerRows, ledgerCsv, ledgerQuery } = await import("../src/lib/data/financial-ledger.ts");
const { reconcile } = await import("../src/app/admin/payments/ledger/actions.ts");
const form = (kind) => {
  const data = new FormData();
  for (const [k, v] of Object.entries({
    id,
    kind,
    booking: id,
    reason: "Room unavailable",
    details: "Room unavailable",
  }))
    data.set(k, v);
  return data;
};
test("landlord controls contain no booking mutation or refund actions", () => {
  for (const base of ["src/app/provider", "src/components/provider"]) {
    for (const path of readdirSync(base, { recursive: true }).filter((p) => p.endsWith(".tsx"))) {
      assert.doesNotMatch(
        readFileSync(resolve(base, path), "utf8"),
        /(?:value=["'](?:cancellation|refund|transfer|reassign|release|allocate)["']|action=\{(?:cancel|terminate|updateBooking|allocate|reassign|release|refund))/i,
        path,
      );
    }
  }
});
test("landlords can report inability to the agency but cannot act on a booking", async () => {
  calls.length = 0;
  profile.role = "landlord";
  for (const kind of [
    "cancellation",
    "terminate",
    "refund",
    "transfer",
    "reassign",
    "allocate",
    "release",
    "modify",
    "reject",
  ]) {
    await assert.rejects(requestChange(form(kind)), /error=/);
    await assert.rejects(requestReview(form(kind)), /login/);
  }
  assert.equal(calls.length, 0);
  await assert.rejects(requestChange(form("correction")), /message=/);
  assert.equal(calls[0].path, "portal_requests");
  assert.equal(JSON.parse(calls[0].body).booking_id, null);
});
test("only owner sees activity and only owner or finance can query or reconcile", async () => {
  for (const role of ["manager", "support", "finance", "owner"]) {
    staff.role = role;
    calls.length = 0;
    if (role === "owner") await requireAdmin("/admin/activity");
    else await assert.rejects(requireAdmin("/admin/activity"), /admin/);
    if (["manager", "support"].includes(role)) {
      await assert.rejects(ledgerRows({}), /admin/);
      await assert.rejects(reconcile(form("adjustment")), /admin/);
      assert.equal(calls.length, 3);
      assert.ok(calls.every((c) => c.path === "audit_events" && JSON.parse(c.body).result === "failure"));
    } else {
      await ledgerRows({});
      assert.match(calls.at(-1).path, /transaction_register/);
    }
  }
});
test("reconciliation rejects missing explanations and disallowed operations before write", async () => {
  staff.role = "finance";
  calls.length = 0;
  const data = form("review");
  data.delete("reason");
  await assert.rejects(reconcile(data), /reason/);
  await assert.rejects(reconcile(form("refund")), /error=/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.path === "audit_events" && JSON.parse(c.body).result === "failure"));
});
test("failed writes log server identity and limited metadata without secrets", async () => {
  calls.length = 0;
  staff.role = "owner";
  process.env.AGENCY_TRUSTED_IP_HEADER = "x-proxy-client";
  await assert.rejects(
    adminRest("agency_staff", {
      method: "POST",
      headers: { "X-Agency-Actor": "spoof" },
      body: "password-secret",
    }),
    /private/,
  );
  delete process.env.AGENCY_TRUSTED_IP_HEADER;
  assert.equal(calls[0].headers["x-agency-actor"], staff.email);
  const audit = calls[1];
  assert.equal(audit.path, "audit_events");
  assert.equal(JSON.parse(audit.body).result, "failure");
  assert.equal(audit.headers["x-agency-actor"], staff.email);
  assert.equal(audit.headers["x-agency-ip"], "192.0.2.1");
  assert.match(audit.headers["x-agency-session"], /^[0-9a-f]{24}$/);
  assert.doesNotMatch(JSON.stringify(audit), /secret|private|spoof/);
});
test("ledger filters use current status, Lagos days and encoded search. CSV escapes spreadsheet formulas", () => {
  const params = new URL(
    ledgerQuery({
      from: "2026-12-10",
      to: "2026-12-10",
      status: "difference",
      q: "A&B",
      property_id: id,
      booking_id: id,
      provider_id: id,
      kind: "settlement",
    }),
    "https://example.test",
  ).searchParams;
  assert.deepEqual(params.getAll("created_at"), [
    "gte.2026-12-09T23:00:00.000Z",
    "lt.2026-12-10T23:00:00.000Z",
  ]);
  assert.equal(params.get("current_status"), "eq.difference");
  assert.equal(params.get("search_text"), "ilike.*A&B*");
  for (const k of ["property_id", "provider_id", "booking_id"]) assert.equal(params.get(k), "eq." + id);
  const csv = ledgerCsv([{ reason: '=X("abc")', actual_kobo: -50 }]);
  assert.ok(csv.includes('"\'=X(""abc"")"'));
  assert.ok(csv.includes('"-50"'));
});
