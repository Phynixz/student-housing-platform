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
let result;
let account;
let cleared = 0;
mock.module(file("src/lib/admin/audit.ts"), {namedExports:{accountEvent:async()=>{},observe:async()=>true}});
mock.module(file("src/lib/supabase/auth-server.ts"), {
  namedExports: {
    adoptAuthTokens: async () => result,
    clearAuthSession: async () => { cleared += 1; },
    exchangeSignupCode: async (code) => code === "valid-code" ? result : { user: null, error: "Invalid code" },
    verifySignupTokenHash: async (hash) => hash === "valid-hash" ? result : { user: null, error: "Invalid token" },
  },
});
mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => account },
});
const { POST } = await import("../src/app/auth/session/route.ts");
const request = (body) => new Request("https://app.example.test/auth/session", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
const confirmation = { accessToken: "a", refreshToken: "b", expiresIn: 3600, flow: "confirmation" };

test("invalid confirmation payloads are rejected", async () => {
  assert.equal((await POST(request(null))).status, 400);
  assert.equal((await POST(request({ accessToken: "a", refreshToken: "b", expiresIn: -1 }))).status, 400);
});

test("token hash confirmation routes both roles and rejects invalid types and reused hashes", async () => {
  for (const role of ["student", "provider"]) {
    result = { user: { id: "user", user_metadata: { account_type: role } }, error: null };
    account = { user: result.user, profile: { id: "user", role: "student" } };
    const response = await POST(request({ tokenHash: "valid-hash", type: "signup", flow: "confirmation" }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).accountType, role);
  }
  assert.equal((await POST(request({ tokenHash: "reused", type: "signup", flow: "confirmation" }))).status, 401);
  assert.equal((await POST(request({ tokenHash: "valid-hash", type: "recovery", flow: "confirmation" }))).status, 400);
});

test("expired or unconfirmed sessions do not authenticate", async () => {
  result = { user: null, error: "Your email address has not been confirmed." };
  assert.equal((await POST(request(confirmation))).status, 401);
});

test("code-based confirmation accepts a verified code and rejects expired codes", async () => {
  result = { user: { id: "user", user_metadata: { account_type: "provider" } }, error: null };
  account = { user: result.user, profile: { id: "user", role: "student" } };
  const valid = await POST(request({ code: "valid-code", flow: "confirmation" }));
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).accountType, "provider");
  assert.equal((await POST(request({ code: "expired-code", flow: "confirmation" }))).status, 401);
});

test("confirmed sessions report their account role", async () => {
  for (const accountType of ["student", "provider"]) {
    result = { user: { id: "user", user_metadata: { account_type: accountType } }, error: null };
    account = { user: result.user, profile: { id: "user", role: "student" } };
    const response = await POST(request(confirmation));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).accountType, accountType);
  }
});

test("confirmation uses a provider's actual profile role instead of stale signup metadata", async () => {
  result = { user: { id: "user", user_metadata: { account_type: "student" } }, error: null };
  account = { user: result.user, profile: { id: "user", role: "provider" } };
  const response = await POST(request(confirmation));
  assert.equal((await response.json()).accountType, "provider");
});

test("confirmation cannot silently assume a role when the profile is unavailable", async () => {
  result = { user: { id: "user" }, error: null };
  account = { user: result.user, profile: null };
  cleared = 0;
  const response = await POST(request(confirmation));
  assert.equal(response.status, 503);
  assert.equal(cleared, 1);
});

test("password recovery keeps working without a profile lookup", async () => {
  result = { user: { id: "user" }, error: null };
  account = { user: result.user, profile: null };
  const response = await POST(request({ accessToken: "a", refreshToken: "b", expiresIn: 3600 }));
  assert.equal(response.status, 200);
});
