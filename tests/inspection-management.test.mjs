import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "next/navigation") return next("next/navigation.js", context);
  if (specifier === "next/cache") return next("next/cache.js", context);
  if (specifier.startsWith("@/")) return next(file(`src/${specifier.slice(2)}.ts`), context);
  return next(specifier, context);
} });
let authorized = true;
let calls = [];
let result = [{ id: "record" }];
mock.module("next/navigation.js", { namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } } });
mock.module("next/cache.js", { namedExports: { revalidatePath: () => {} } });
mock.module(file("src/lib/data/admin.ts"), { namedExports: { requireAdmin: async () => { if (!authorized) throw new Error("forbidden"); } } });
mock.module(file("src/lib/admin/rest.ts"), { namedExports: { adminRest: async (...args) => (await import("../src/lib/supabase/secret-rest.ts")).supabaseSecretRest(...args) } });
mock.module(file("src/lib/supabase/secret-rest.ts"), { namedExports: { supabaseSecretRest: async (...args) => { calls.push(args); return result; } } });
const { updateInspectionStatus } = await import("../src/app/admin/inspections/actions.ts");
function form(status = "confirmed", previous = "requested") {
  const data = new FormData();
  data.set("requestId", "11111111-1111-4111-8111-111111111111");
  data.set("previousStatus", previous);
  data.set("status", status);
  data.set("updatedAt", "2026-12-18T10:00:00+00:00");
  return data;
}
test("only an admin can manage inspections", async () => {
  calls = []; authorized = false;
  await assert.rejects(updateInspectionStatus(form()), /forbidden/);
  assert.equal(calls.length, 0);
  authorized = true;
});
test("confirmation and completion use a conditional update to protect a rescheduled request", async () => {
  for (const [status, previous] of [["confirmed", "requested"], ["completed", "confirmed"], ["declined", "requested"]]) {
    calls = []; result = [{ id: "record" }];
    await assert.rejects(updateInspectionStatus(form(status, previous)), new RegExp(`Inspection\\+${status}`));
    assert.match(calls[0][0], /updated_at=eq\./);
    assert.match(calls[0][0], new RegExp(`status=eq\\.${previous}`));
    assert.deepEqual(JSON.parse(calls[0][1].body), { status });
  }
});
test("stale requests and invalid transitions cannot be reported as successful", async () => {
  calls = []; result = [];
  await assert.rejects(updateInspectionStatus(form()), /request\+has\+changed/);
  calls = [];
  await assert.rejects(updateInspectionStatus(form("completed", "requested")), /could\+not\+be\+updated/);
  assert.equal(calls.length, 0);
});
