import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    return nextResolve(specifier, context);
  },
});
mock.module(file("src/lib/supabase/config.ts"), {
  namedExports: { supabasePublicConfig: { url: "https://auth.example.test", publishableKey: "test-key" } },
});
const { NextRequest } = await import("next/server.js");
const { proxy } = await import("../src/proxy.ts");
const { proxy: publicSessionProxy } = await import("../proxy.ts");
const { safeAdminNextPath } = await import("../src/lib/supabase/auth-shared.ts");
const request = (cookie) => new NextRequest("https://app.example.test/account", { headers: { cookie } });

test("refreshes an expired session and forwards new cookies to the request and browser", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls += 1;
    assert.match(String(url), /grant_type=refresh_token/);
    assert.equal(JSON.parse(options.body).refresh_token, "old-refresh");
    return Response.json({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600, user: { email_confirmed_at: "2026-01-01" } });
  };
  try {
    const response = await proxy(request("student-housing-refresh-token=old-refresh"));
    assert.equal(calls, 1);
    assert.equal(response.cookies.get("student-housing-access-token").value, "new-access");
    assert.equal(response.cookies.get("student-housing-refresh-token").value, "new-refresh");
    assert.match(response.headers.get("x-middleware-request-cookie"), /student-housing-access-token=new-access/);
    assert.match(response.headers.get("cache-control"), /no-store/);
  } finally { globalThis.fetch = original; }
});

test("does not refresh an active access token and does not persist rejected refreshes", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return Response.json({ error: "invalid_grant" }, { status: 400 }); };
  try {
    const active = await proxy(request("student-housing-access-token=valid; student-housing-refresh-token=refresh"));
    assert.equal(calls, 0);
    assert.equal(active.cookies.get("student-housing-access-token"), undefined);
    const rejected = await proxy(request("student-housing-refresh-token=invalid"));
    assert.equal(calls, 1);
    assert.equal(rejected.cookies.get("student-housing-access-token"), undefined);
  } finally { globalThis.fetch = original; }
});

test("coalesces overlapping refreshes for the same token in one process", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  let finish;
  const ready = new Promise((resolve) => { finish = resolve; });
  globalThis.fetch = async () => {
    calls += 1;
    await ready;
    return Response.json({ access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600, user: { email_confirmed_at: "2026-01-01" } });
  };
  try {
    const first = proxy(request("student-housing-refresh-token=old-refresh"));
    const second = proxy(request("student-housing-refresh-token=old-refresh"));
    finish();
    const responses = await Promise.all([first, second]);
    assert.equal(calls, 1);
    assert.ok(responses.every((response) => response.cookies.get("student-housing-refresh-token").value === "new-refresh"));
  } finally { globalThis.fetch = original; }
});

test("temporary refresh failures return an explicit retryable error without replacing cookies", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: "unavailable" }, { status: 503 });
  try {
    const response = await proxy(request("student-housing-refresh-token=old-refresh"));
    assert.equal(response.status, 503);
    assert.equal(response.cookies.get("student-housing-refresh-token"), undefined);
    assert.match(response.headers.get("cache-control"), /no-store/);
  } finally { globalThis.fetch = original; }
});

test("public account proxy leaves public pages and admin sign-in reachable", async () => {
  for (const path of ["/", "/admin", "/admin/sign-in", "/admin/inventory"]) {
    const response = await publicSessionProxy(new NextRequest("https://app.example.test" + path));
    assert.equal(response.headers.get("x-middleware-next"), "1");
  }
  const account = await publicSessionProxy(request(""));
  assert.equal(new URL(account.headers.get("location")).pathname, "/login");
});

test("admin sign-in returns to the requested workspace or defaults to the overview", () => {
  assert.equal(safeAdminNextPath("/admin/inventory?propertyId=one"), "/admin/inventory?propertyId=one");
  assert.equal(safeAdminNextPath(undefined), "/admin");
  assert.equal(safeAdminNextPath("/admin/sign-in?next=/admin/reviews"), "/admin");
  assert.equal(safeAdminNextPath("//example.test/admin"), "/admin");
});
