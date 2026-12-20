import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
    if (specifier === "./permissions") return next("./permissions.ts", context);
    if (["next/server", "next/headers"].includes(specifier)) return next(specifier + ".js", context);
    return next(specifier, context);
  },
});
let token;
mock.module("next/server.js", { namedExports: { connection: async () => {} } });
mock.module("next/headers.js", {
  namedExports: {
    cookies: async () => ({
      get: () => ({ value: token }),
      set: (_, value) => {
        token = value;
      },
    }),
  },
});
mock.module(file("src/lib/supabase/config.ts"), {
  namedExports: { supabasePublicConfig: { url: "https://example.test" } },
});
const auth = await import("../src/lib/admin/admin-session.ts");
const { canAccess } = await import("../src/lib/admin/permissions.ts");
test("staff access is owner only", () => {
  assert.equal(canAccess("owner", "/admin/staff"), true);
  for (const role of ["manager", "finance", "support"])
    assert.equal(canAccess(role, "/admin/staff?reset=true"), false);
});
test("an empty 201 bootstraps once and DB changes override environment credentials", async (t) => {
  process.env.SUPABASE_SECRET_KEY = randomUUID();
  process.env.ADMIN_LOGIN_EMAIL = "owner@example.test";
  process.env.ADMIN_LOGIN_PASSWORD = randomUUID();
  delete process.env.ADMIN_STAFF_JSON;
  let account,
    writes = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, "/rest/v1/agency_staff");
    if (options.method === "POST") {
      writes++;
      account = { ...JSON.parse(options.body)[0], status: "active", session_version: randomUUID() };
      return new Response(null, { status: 201 });
    }
    return Response.json(account ? [account] : []);
  });
  const verify = () =>
    auth.verifyAdminCredentials(process.env.ADMIN_LOGIN_EMAIL, process.env.ADMIN_LOGIN_PASSWORD);
  const staff = await verify();
  assert.equal(staff.role, "owner");
  assert.ok(!account.password_hash.includes(process.env.ADMIN_LOGIN_PASSWORD));
  await auth.createAdminSession(staff);
  assert.equal((await auth.getAdminSession()).role, "owner");
  account.session_version = randomUUID();
  assert.equal(await auth.getAdminSession(), null);
  account.must_reset = true;
  await assert.rejects(auth.createAdminSession(await verify()), /Setup required/);
  account.status = "disabled";
  assert.equal(await verify(), null);
  assert.equal(writes, 1);
});
