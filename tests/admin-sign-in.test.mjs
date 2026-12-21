import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(name, context, next) {
    if (name === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (name.startsWith("@/")) return next(file("src/" + name.slice(2) + ".ts"), context);
    if (["next/navigation", "next/headers"].includes(name)) return next(name + ".js", context);
    return next(name, context);
  },
});

const owner = { id: "staff-id", email: "owner@example.test", role: "owner", must_reset: false };
let verify, active, audit;
mock.module("next/navigation.js", {
  namedExports: {
    redirect: (url) => {
      throw new Error(url);
    },
  },
});
mock.module("next/headers.js", {
  namedExports: { headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) },
});
mock.module(file("src/lib/admin/admin-session.ts"), {
  namedExports: {
    verifyAdminCredentials: () => verify(),
    clearAdminSession: async () => {
      active = false;
    },
    createAdminSession: async (account) => {
      active = true;
      return account.role;
    },
    completeStaffSetup: async () => false,
    getAdminSession: async () => null,
  },
});
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: {
    supabaseSecretRest: async (path, options) => {
      if (path === "rpc/record_staff_login") return true;
      assert.equal(path, "audit_events");
      return audit(JSON.parse(options.body));
    },
  },
});
const { adminSignIn } = await import("../src/app/admin/sign-in/actions.ts");
const signIn = () => {
  active = false;
  const form = new FormData();
  form.set("email", owner.email);
  form.set("password", "test-only");
  return adminSignIn(form);
};

test("a stale credential checker cannot crash sign-in or grant access", async () => {
  audit = () => {};
  verify = () => true;
  await assert.rejects(signIn(), /sign-in\?error=/);
  assert.equal(active, false);
  verify = () => {
    throw new Error("lookup failed");
  };
  await assert.rejects(signIn(), /sign-in\?error=/);
  assert.equal(active, false);
});

test("owner reaches the overview with either version of the audit table", async () => {
  verify = async () => owner;
  for (const legacy of [true, false]) {
    const saved = [];
    audit = (body) => {
      if (legacy && "result" in body) {
        throw new Error(
          'Supabase server request failed with status 400: {"code":"PGRST204","message":"Could not find the \'result\' column of \'audit_events\' in the schema cache"}',
        );
      }
      saved.push(body);
    };
    await assert.rejects(signIn(), { message: "/admin" });
    assert.equal(active, true);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].actor, owner.email);
    assert.equal(saved[0].result ?? saved[0].detail, "success");
  }
});

test("a telemetry outage is surfaced without losing the authenticated session", async () => {
  verify = async () => owner;
  audit = () => {
    throw new Error("audit inaccessible");
  };
  await assert.rejects(signIn(), {message:"/admin"});
  assert.equal(active, true);
});
