import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";
import ts from "typescript";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/components/account/StudentAccountContent") return nextResolve(file("src/components/account/StudentAccountContent.tsx"), context);
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    if (specifier === "next/headers" || specifier === "next/navigation" || specifier === "next/server") return nextResolve(`${specifier}.js`, context);
    if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (new URL(url).pathname.endsWith(".tsx")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});
const stored = [];
const cookieValues = new Map();
let restCalls = 0;
let restResult = [];
let signupProfiles = [{ id: "new-user", role: "student" }];
let profileReadFails = false;
let secretConfigured = true;
mock.module(file("src/lib/admin/audit.ts"), {namedExports:{accountEvent:async()=>{},observe:async()=>true}});
mock.module("next/headers.js", {
  namedExports: {
    cookies: async () => ({
      set: (...args) => { stored.push(args); cookieValues.set(args[0], args[1]); },
      get: (name) => cookieValues.has(name) ? { value: cookieValues.get(name) } : undefined,
    }),
  },
});
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: async () => { restCalls += 1; return restResult; } },
});
mock.module(file("src/components/account/StudentAccountContent.tsx"), {
  defaultExport: () => null,
});
mock.module(file("src/lib/supabase/config.ts"), {
  namedExports: { supabasePublicConfig: { url: "https://auth.example.test", publishableKey: "test-key" } },
});
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: {
    isSupabaseSecretKeyConfigured: () => secretConfigured,
    supabaseSecretRest: async () => {
      if (profileReadFails) throw new Error("SQL secret detail");
      return signupProfiles;
    },
  },
});
const { adoptAuthTokens, exchangeSignupCode, getCurrentUser, resendSignupConfirmation, signInWithPassword, signUpWithPassword, verifySignupTokenHash } = await import("../src/lib/supabase/auth-server.ts");
const { getCurrentAccount } = await import("../src/lib/data/account.ts");
const { requireLandlord } = await import("../src/lib/data/landlord-auth.ts");
const { default: StudentAccountRoute } = await import("../src/components/account/StudentAccountRoute.tsx");
const { POST: confirmSession } = await import("../src/app/auth/session/route.ts");

test("resend sends its callback as the Supabase redirect_to query parameter", async () => {
  const oldFetch = globalThis.fetch;
  let url;
  globalThis.fetch = async (input) => { url = new URL(input); return new Response("{}", { status: 200 }); };
  try {
    await resendSignupConfirmation("test@example.com", "https://app.example.test/auth/confirm?next=%2Faccount");
    assert.equal(url.searchParams.get("redirect_to"), "https://app.example.test/auth/confirm?next=%2Faccount");
  } finally { globalThis.fetch = oldFetch; }
});

test("signup passes the callback to Supabase without creating a local session", async () => {
  const oldFetch = globalThis.fetch;
  let url;
  let body;
  stored.length = 0;
  globalThis.fetch = async (input, options) => { url = new URL(input); body = JSON.parse(options.body); return Response.json({ id: "new-user" }); };
  try {
    const callback = "https://app.example.test/auth/confirm?next=%2Faccount";
    const result = await signUpWithPassword("Test User", "user@example.test", "password123", "student", callback);
    assert.equal(result.user.id, "new-user");
    assert.equal(url.searchParams.get("redirect_to"), callback);
    assert.equal(body.code_challenge, undefined);
    assert.equal(stored.length, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test("signup and login never expose unexpected upstream errors", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ code: "db_failure", message: "SQL secret /internal/path" }, { status: 500 });
    for (const role of ["student", "provider"]) {
      const result = await signUpWithPassword("Test User", "user@example.test", "password123", role);
      assert.equal(result.user, null);
      assert.equal(result.error, "Unable to create your account.");
    }
    assert.equal((await signInWithPassword("user@example.test", "password123")).error, "Unable to sign in.");
    globalThis.fetch = async () => Response.json({ code: "user_already_exists", message: "private detail" }, { status: 422 });
    assert.equal((await signUpWithPassword("Test User", "user@example.test", "password123", "student")).error, "User already registered");
    globalThis.fetch = async () => Response.json({ id: "obfuscated-user", identities: [] });
    assert.equal((await signUpWithPassword("Test User", "user@example.test", "password123", "student")).error, "User already registered");
    globalThis.fetch = async () => Response.json({});
    assert.ok((await signUpWithPassword("Test User", "user@example.test", "password123", "student")).error);
  } finally { globalThis.fetch = original; }
});

test("student and landlord signup require a real profile and fail safely if it is missing or unreadable", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ id: "new-user", identities: [{ id: "identity" }] });
  try {
    for (const role of ["student", "provider"]) {
      signupProfiles = [{ id: "new-user", role: "student" }];
      assert.equal((await signUpWithPassword("Test User", "user@example.test", "password123", role)).user.id, "new-user");
      signupProfiles = [];
      const missing = await signUpWithPassword("Test User", "user@example.test", "password123", role);
      assert.equal(missing.user, null);
      assert.match(missing.error, /could not be verified/);
      profileReadFails = true;
      const failure = await signUpWithPassword("Test User", "user@example.test", "password123", role);
      assert.doesNotMatch(failure.error, /SQL secret/);
      assert.equal(failure.user, null);
      profileReadFails = false;
    }
    secretConfigured = false;
    assert.ok((await signUpWithPassword("Test User", "user@example.test", "password123", "student")).error);
  } finally {
    globalThis.fetch = original; signupProfiles = [{ id: "new-user", role: "student" }]; profileReadFails = false; secretConfigured = true;
  }
});

test("signup token hash establishes a confirmed session on a device with no verifier", async () => {
  const original = globalThis.fetch;
  cookieValues.clear(); stored.length = 0;
  let calls = 0;
  globalThis.fetch = async (input, options) => {
    calls += 1;
    if (String(input).endsWith("/auth/v1/verify")) {
      assert.deepEqual(JSON.parse(options.body), { type: "signup", token_hash: "one-time-hash" });
      return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 });
    }
    return Response.json({ id: "user", email_confirmed_at: "2026-01-01" });
  };
  try {
    assert.equal((await verifySignupTokenHash("one-time-hash")).user.id, "user");
    assert.equal(calls, 2);
    assert.equal(cookieValues.get("student-housing-access-token"), "access");
    assert.equal(cookieValues.get("student-housing-refresh-token"), "refresh");
    assert.ok(stored.every(([, , options]) => options.httpOnly && options.sameSite === "lax"));
  } finally { globalThis.fetch = original; cookieValues.clear(); }
});

test("invalid, expired, reused and unconfirmed token hashes do not establish sessions", async () => {
  const original = globalThis.fetch;
  try {
    for (const reason of ["invalid", "expired", "reused"]) {
      cookieValues.clear(); stored.length = 0;
      globalThis.fetch = async () => Response.json({ error: reason }, { status: 403 });
      assert.ok((await verifySignupTokenHash(reason)).error);
      assert.equal(stored.length, 0);
    }
    stored.length = 0;
    globalThis.fetch = async (input) => String(input).endsWith("/auth/v1/verify")
      ? Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 })
      : Response.json({ id: "user", email_confirmed_at: null });
    assert.ok((await verifySignupTokenHash("hash")).error);
    assert.equal(stored.length, 0);
  } finally { globalThis.fetch = original; cookieValues.clear(); }
});

test("password sign-in does not store an unconfirmed session", async () => {
  const oldFetch = globalThis.fetch;
  stored.length = 0;
  globalThis.fetch = async () => Response.json({
    access_token: "access", refresh_token: "refresh", expires_in: 3600,
    user: { id: "user", email_confirmed_at: null },
  });
  try {
    assert.equal((await signInWithPassword("user@example.test", "password123")).error, "Email not confirmed");
    assert.equal(stored.length, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test("PKCE exchanges only with the browser verifier and a confirmed user", async () => {
    const original = globalThis.fetch;
    cookieValues.clear(); stored.length = 0;
    let calls = 0;
    globalThis.fetch = async (input, options) => {
      calls += 1;
      if (String(input).includes("grant_type=pkce")) {
        assert.deepEqual(JSON.parse(options.body), { auth_code: "code", code_verifier: "verifier" });
        return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 });
      }
      return Response.json({ id: "user", email_confirmed_at: "2026-01-01" });
    };
    try {
      assert.ok((await exchangeSignupCode("code")).error);
      assert.equal(calls, 0);
      cookieValues.set("student-housing-signup-verifier", "verifier");
      assert.equal((await exchangeSignupCode("code")).user.id, "user");
      assert.equal(cookieValues.get("student-housing-access-token"), "access");
      assert.equal(cookieValues.get("student-housing-signup-verifier"), "");
    } finally { globalThis.fetch = original; cookieValues.clear(); }
});

test("expired PKCE codes never establish a session", async () => {
    const original = globalThis.fetch;
    cookieValues.clear(); stored.length = 0;
    cookieValues.set("student-housing-signup-verifier", "verifier");
    globalThis.fetch = async () => Response.json({ error: "expired" }, { status: 400 });
    try {
      assert.ok((await exchangeSignupCode("expired")).error);
      assert.equal(stored.length, 0);
    } finally { globalThis.fetch = original; cookieValues.clear(); }
});

test("PKCE exchange never stores a session when the user is unconfirmed", async () => {
  const original = globalThis.fetch;
  cookieValues.clear(); stored.length = 0;
  cookieValues.set("student-housing-signup-verifier", "verifier");
  globalThis.fetch = async (input) => String(input).includes("grant_type=pkce")
    ? Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 })
    : Response.json({ id: "user", email_confirmed_at: null });
  try {
    assert.ok((await exchangeSignupCode("code")).error);
    assert.equal(stored.length, 0);
  } finally { globalThis.fetch = original; cookieValues.clear(); }
});

test("confirmation only stores a session after Supabase confirms the email", async () => {
  const oldFetch = globalThis.fetch;
  stored.length = 0;
  cookieValues.clear();
  globalThis.fetch = async () => Response.json({ id: "student", email_confirmed_at: null });
  try {
    assert.ok((await adoptAuthTokens("access", "refresh", 3600)).error);
    assert.equal(stored.length, 0);
    globalThis.fetch = async () => Response.json({ id: "student", email_confirmed_at: "2026-01-01T00:00:00Z" });
    assert.equal((await adoptAuthTokens("access", "refresh", 3600)).user.id, "student");
    assert.equal(stored.length, 2);
    assert.ok(stored.every(([, , options]) => options.httpOnly && options.sameSite === "lax"));
    assert.equal((await getCurrentUser()).id, "student");
  } finally { globalThis.fetch = oldFetch; }
});

test("an unconfirmed token cannot enter student account data or the landlord guard", async () => {
  const oldFetch = globalThis.fetch;
  cookieValues.set("student-housing-access-token", "unconfirmed");
  restCalls = 0;
  globalThis.fetch = async () => Response.json({ id: "user", email_confirmed_at: null });
  try {
    assert.equal(await getCurrentUser(), null);
    assert.deepEqual(await getCurrentAccount(), { user: null, profile: null });
    const workspace = StudentAccountRoute({ section: "overview" }).props.children;
    await assert.rejects(workspace.type(workspace.props), /REDIRECT:\/login\?next=%2Faccount/);
    await assert.rejects(requireLandlord(), /REDIRECT:\/login\?next=\/provider/);
    assert.equal(restCalls, 0);
  } finally { globalThis.fetch = oldFetch; cookieValues.clear(); }
});

test("the confirmation route persists the verified session and resolves its profile role", async () => {
  const oldFetch = globalThis.fetch;
  cookieValues.clear(); stored.length = 0;
  restResult = [{ id: "user", role: "provider" }];
  globalThis.fetch = async () => Response.json({
    id: "user", email_confirmed_at: "2026-01-01T00:00:00Z",
    user_metadata: { account_type: "student" },
  });
  try {
    const response = await confirmSession(new Request("https://app.example.test/auth/session", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresIn: 3600, flow: "confirmation" }),
    }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).accountType, "provider");
    assert.equal(cookieValues.get("student-housing-access-token"), "access");
    assert.equal(cookieValues.get("student-housing-refresh-token"), "refresh");
    assert.equal((await getCurrentUser()).id, "user");
  } finally { globalThis.fetch = oldFetch; cookieValues.clear(); restResult = []; }
});

test("token hash callback establishes each role on a new device and rejects a reused link", async () => {
  const original = globalThis.fetch;
  try {
    for (const role of ["student", "provider"]) {
      cookieValues.clear(); stored.length = 0;
      restResult = [{ id: "user", role }];
      let used = false;
      globalThis.fetch = async (input, options) => {
        if (String(input).endsWith("/auth/v1/verify")) {
          assert.deepEqual(JSON.parse(options.body), { type: "signup", token_hash: "hash" });
          if (used) return Response.json({ error: "expired" }, { status: 403 });
          used = true;
          return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600 });
        }
        return Response.json({ id: "user", email_confirmed_at: "2026-01-01", user_metadata: { account_type: role } });
      };
      const request = () => new Request("https://app.example.test/auth/session", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ tokenHash: "hash", type: "signup", flow: "confirmation" }),
      });
      const response = await confirmSession(request());
      assert.equal(response.status, 200);
      assert.equal((await response.json()).accountType, role);
      assert.equal(cookieValues.get("student-housing-refresh-token"), "refresh");
      stored.length = 0;
      assert.equal((await confirmSession(request())).status, 401);
      assert.equal(stored.length, 0);
    }
  } finally { globalThis.fetch = original; cookieValues.clear(); restResult = []; }
});
