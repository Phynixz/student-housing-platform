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
let existing = [];
let inserted = [{ id: "request" }];
let role = "student";
let calls = [];
mock.module("next/navigation.js", { namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } } });
mock.module("next/cache.js", { namedExports: { revalidatePath: () => {} } });
mock.module(file("src/lib/data/account.ts"), { namedExports: { getCurrentAccount: async () => ({ user: { id: "student" }, profile: { role } }) } });
mock.module(file("src/lib/data/public-properties.ts"), { namedExports: { getRoomInventorySummary: async () => [{ room_type_id: "room", available_rooms: 1 }] } });
mock.module(file("src/lib/supabase/authenticated-rest.ts"), { namedExports: { supabaseAuthenticatedRest: async (...args) => { calls.push(args); return args[1]?.method === "POST" ? inserted : existing; } } });
const { requestInspection } = await import("../src/app/properties/inspection-actions.ts");
const initial = { status: "idle", message: "" };
function form() {
  const data = new FormData();
  for (const [key, value] of Object.entries({ propertyId: "property", propertySlug: "home", roomTypeId: "room", phone: "08012345678", preferredDate: "2099-01-01", occupantGroupSize: "1" })) data.set(key, value);
  return data;
}
test("a student request is only successful after a row is created", async () => {
  calls = []; existing = []; inserted = [{ id: "request" }]; role = "student";
  assert.equal((await requestInspection(initial, form())).status, "success");
  assert.equal(JSON.parse(calls[1][1].body).status, "requested");
  inserted = [];
  assert.equal((await requestInspection(initial, form())).status, "error");
});
test("duplicate requests and non-student accounts are rejected", async () => {
  existing = [{ id: "existing", status: "requested" }]; calls = [];
  assert.match((await requestInspection(initial, form())).message, /already have an active/i);
  assert.equal(calls.length, 1);
  role = "provider"; calls = [];
  assert.equal((await requestInspection(initial, form())).status, "error");
  assert.equal(calls.length, 0);
});
