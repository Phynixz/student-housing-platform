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
test("refund is visible but unavailable and crafted submissions are refused", async () => {
  calls.length = 0;
  profile.role = "student";
  assert.match(
    readFileSync("src/components/account/BookingReviews.tsx", "utf8"),
    /Refund payments are disabled/,
  );
  assert.match(
    readFileSync("src/components/admin/CancellationCases.tsx", "utf8"),
    /Refund payments disabled/,
  );
  await assert.rejects(requestReview(form("refund")), /error=/);
  assert.equal(calls.length, 0);
  await assert.rejects(requestReview(form("cancellation")), /message=/);
  assert.equal(calls[0].path, "rpc/request_cancellation");
  assert.equal(calls[0].headers["x-agency-actor"], id);
  assert.equal(JSON.parse(calls[0].body).p_booking, id);
  const forged = form("cancellation");
  forged.set("cause", "agency_failure");
  await assert.rejects(requestReview(forged), /error=/);
  assert.equal(calls.length, 1);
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

const { GET: exportAudit } = await import("../src/app/admin/activity/export/route.ts");
const { selection, activities, overview, cursor } = await import("../src/lib/data/activity.ts");
const { accountEvent } = await import("../src/lib/admin/audit.ts");
test("audit views and downloads check the current role before reading data", async () => {
  for (const role of ["finance", "manager", "support"]) {
    staff.role = role;
    calls.length = 0;
    await assert.rejects(overview({ section: "overview" }), /admin/);
    await assert.rejects(activities({ section: "security" }), /admin/);
    await assert.rejects(
      exportAudit(new Request("https://example.test/admin/activity/export?section=finance")),
      /admin/,
    );
    assert.equal(calls.length, 3);
    assert.ok(calls.every((c) => c.path === "audit_events" && JSON.parse(c.body).action === "access_denied"));
  }
});
test("invalid filters never silently broaden the export", async () => {
  staff.role = "owner";
  calls.length = 0;
  assert.throws(() => selection({ from: "2026-02-30" }));
  assert.throws(() => selection({ from: "2026-12-02", to: "2026-12-01" }));
  assert.throws(() => selection({ section: "bogus" }));
  assert.throws(() => cursor({ after: "a", last: "b" }));
  assert.equal(
    (await exportAudit(new Request("https://example.test/admin/activity/export?actor_id=forged"))).status,
    400,
  );
  assert.equal(calls[0].path, "audit_events");
  assert.equal(JSON.parse(calls[0].body).result, "failure");
});
test("CSV keeps server filters across pages, quotes cells and logs only allowed fields", async () => {
  staff.role = "owner";
  calls.length = 0;
  const row = {
    event_id: "a/42",
    created_at: "2026-12-20T10:01:02.123456+00:00",
    actor: "@example",
    action: "role_changed",
    detail: 'two "roles"',
  };
  auditPages = [Array.from({ length: 200 }, () => row), [{ ...row, event_id: "a/41" }]];
  const query = {
    section: "security",
    severity: "critical",
    action: "role_changed",
    from: "2026-12-01",
    actor_id: id,
  };
  const res = await exportAudit(
    new Request(
      "https://example.test/admin/activity/export?" +
        new URLSearchParams({ ...query, actor: "spoof", access_token: "not-logged" }),
    ),
  );
  assert.equal(res.status, 200);
  const csv = await res.text();
  assert.equal(csv.trim().split("\r\n").length, 202);
  assert.ok(csv.includes("'@example") && csv.includes('two ""roles""'));
  const [one, two] = calls.filter((c) => c.path === "rpc/audit_centre");
  assert.deepEqual(JSON.parse(one.body).p_filters, query);
  assert.deepEqual(JSON.parse(two.body).p_filters, query);
  assert.deepEqual(JSON.parse(two.body).p_cursor, { at: row.created_at, id: row.event_id });
  const event = JSON.parse(calls.find((c) => c.path === "audit_events").body);
  assert.equal(event.actor, staff.email);
  assert.equal(event.action, "export");
  assert.deepEqual(JSON.parse(event.detail), { format: "CSV", section: "audit/security", filters: query });
  assert.doesNotMatch(JSON.stringify(calls), /not-logged|spoof/);
});
test("account recovery records a digest without submitted credentials", async () => {
  calls.length = 0;
  await accountEvent("password_reset_requested", false, undefined, "private@example.test");
  assert.equal(JSON.parse(calls[0].body).result, "failure");
  assert.doesNotMatch(JSON.stringify(calls), /private@|session-secret/);
});

test("history fallback only handles an absent centre and never an access denial", async () => {
  const { missingCentre, recentHistory } = await import("../src/lib/data/activity.ts");
  assert.equal(missingCentre(Error("PGRST202 public.audit_centre")), true);
  assert.equal(missingCentre(Error("42501 Owner permission required")), false);
  staff.role = "manager";
  await assert.rejects(recentHistory({ section: "staff" }), /admin/);
  staff.role = "owner";
});
test("finance users cannot change commission rates", async () => {
  const { configureFinances } = await import("../src/app/admin/payments/finance-actions.ts");
  staff.role = "finance";
  calls.length = 0;
  await assert.rejects(configureFinances(form("terms")), /Only\+owners/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "audit_events");
  assert.equal(JSON.parse(calls[0].body).result, "failure");
  staff.role = "owner";
});

test("band configuration uses kobo and basis points and never accepts an inverted interval", async () => {
  const { configureFinances } = await import("../src/app/admin/payments/finance-actions.ts");
  staff.role = "owner";
  calls.length = 0;
  const data = form("band");
  for (const [k, v] of Object.entries({
    min: "100000.05",
    max: "300000",
    rate: "7.25",
    effective: "2027-01-02",
    enabled: "true",
  }))
    data.set(k, v);
  await assert.rejects(configureFinances(data), /message=/);
  assert.equal(calls[0].path, "rpc/configure_finances");
  assert.deepEqual(JSON.parse(calls[0].body), {
    p_kind: "band",
    p_revision: null,
    p_rate: 725,
    p_min: 10000005,
    p_max: 30000000,
    p_enabled: true,
    p_effective: "2027-01-02",
  });
  data.set("max", "50000");
  await assert.rejects(configureFinances(data), /error=/);
  assert.equal(calls[1].path, "audit_events");
});
test("case approval requires owner and explicit confirmation, excludes student-supplied totals", async () => {
  const { decideCancellation } = await import("../src/app/admin/payments/finance-actions.ts");
  const data = form("cancellation");
  data.set("refund_kobo", "50000000");
  staff.role = "finance";
  calls.length = 0;
  await assert.rejects(decideCancellation(data), /Only\+owners/);
  staff.role = "owner";
  await assert.rejects(decideCancellation(data), /error=/);
  data.set("confirmed", "on");
  data.set("decision", "approved");
  data.set("cause", "agency_failure");
  await assert.rejects(decideCancellation(data), /message=/);
  const call = calls.at(-1);
  assert.equal(call.path, "rpc/decide_cancellation");
  assert.equal(JSON.parse(call.body).p_manual, null);
  assert.doesNotMatch(call.body, /50000000/);
});
test("statement export locks provider scope, separates test and live, and escapes formulas", async () => {
  const { selection, reportRows, download, landlordRows } =
    await import("../src/lib/data/finance-reports.ts");
  assert.throws(() => selection({ report: "__proto__" }));
  assert.throws(() => selection({ mode: "unpaid", report: "charges" }));
  assert.throws(() => selection({ from: "2026-02-31" }));
  staff.role = "support";
  calls.length = 0;
  await assert.rejects(reportRows(selection({})), /admin/);
  staff.role = "owner";
  profile.role = "landlord";
  await landlordRows({ provider_id: "other", mode: "live", report: "refunds", from: "2026-12-21" });
  const q = new URL(calls.at(-1).path, "https://local.test").searchParams;
  assert.equal(q.get("provider_id"), "eq." + id);
  assert.equal(q.get("mode"), "eq.live");
  assert.equal(q.get("created_at"), "gte.2026-12-20T23:00:00.000Z");
  assert.doesNotMatch(q.get("select"), /staff_id|student_id|agency_received/);
  const res = download([{ property_name: "=danger", agency_received_kobo: 666 }], "settlements", true);
  const csv = await res.text();
  assert.match(csv, /'=danger/);
  assert.doesNotMatch(csv, /666/);
});

test("notifications open matching records with role-filtered agency links", async () => {
  const { agencyLink, personalLink } = await import("../src/lib/notification-links.ts");
  const base = { record_id: id, property_id: id };
  assert.equal(agencyLink({ ...base, queue: "activity", topic: "security" }, "finance"), null);
  assert.equal(agencyLink({ ...base, queue: "payments", topic: "cancellation" }, "support"), null);
  assert.equal(
    agencyLink({ ...base, queue: "payments", topic: "cancellation" }, "finance"),
    "/admin/payments?table.cancellation-requests.record=" + id + "#financial-review",
  );
  assert.equal(
    agencyLink({ ...base, queue: "reviews", topic: "property_detail_submissions" }, "manager"),
    "/admin/reviews?queue=property-details&record=" + id + "&propertyId=" + id,
  );
  assert.equal(personalLink({ ...base, topic: "booking" }, true), "/account/bookings#booking-" + id);
  assert.equal(
    personalLink({ ...base, topic: "occupant" }, false),
    "/provider/properties/" + id + "#occupant-" + id,
  );
  assert.equal(personalLink({ ...base, topic: "cancellation" }, false), null);
  assert.equal(personalLink({ ...base, record_id: "//example.test", topic: "booking" }, true), null);
});
test("intervention is context on an agency request only", async () => {
  profile.role = "landlord";
  calls.length = 0;
  const data = form("correction");
  data.set("intervention", id);
  await assert.rejects(requestChange(data), /message=/);
  assert.equal(calls.length, 1);
  const sent = JSON.parse(calls[0].body);
  assert.equal(sent.booking_id, null);
  assert.equal(sent.intervention_booking_id, id);
  data.set("kind", "archive");
  await assert.rejects(requestChange(data), /error=/);
  assert.equal(calls.length, 1);
});
test("check-in confirmation requires agency confirmation, identity and evidence", async () => {
  const { confirmCheckIn } = await import("../src/app/admin/payments/finance-actions.ts");
  staff.role = "support";
  calls.length = 0;
  const data = form("check-in");
  data.set("date", "2027-02-02");
  await assert.rejects(confirmCheckIn(data), /admin/);
  staff.role = "finance";
  await assert.rejects(confirmCheckIn(data), /error=/);
  data.set("verified", "on");
  data.set("revision", "5");
  await assert.rejects(confirmCheckIn(data), /message=/);
  const sent = calls.at(-1);
  assert.equal(sent.path, "rpc/confirm_booking_date");
  assert.deepEqual(JSON.parse(sent.body), { p_booking: id, p_date: "2027-02-02", p_previous: 5 });
  staff.role = "owner";
});
