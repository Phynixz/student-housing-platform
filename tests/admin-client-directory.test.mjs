import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(file(`src/${specifier.slice(2)}.ts`), context);
  if (specifier === "next/navigation") return next("next/navigation.js", context);
  if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
  return next(specifier, context);
} });
mock.module(file("src/lib/admin/audit.ts"),{namedExports:{ auditHeaders:async email=>({"x-agency-actor":email}),recordFailure:async()=>{} }});
let authorized = true;
let requests = [];
let fail = false;
mock.module("next/navigation.js", { namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } } });
mock.module(file("src/lib/data/admin.ts"), { namedExports: { requireAdmin: async () => { if (!authorized) throw new Error("ADMIN_REQUIRED"); } } });
mock.module(file("src/lib/admin/admin-session.ts"), { namedExports: { getAdminSession: async () => ({ email: "admin@example.test" }) } });
mock.module(file("src/lib/supabase/secret-rest.ts"), { namedExports: { supabaseSecretRest: async (path, options) => {
  requests.push({ path, options });
  if (fail) throw new Error("private database details");
  if(path==="rpc/search_directory")return [{id}];
  return path.startsWith("providers?") ? [] : "00000000-0000-4000-8000-000000000001";
} } });
const { getAdminClients } = await import("../src/lib/data/admin-clients.ts");
const { updatePropertyDescription } = await import("../src/app/admin/properties/actions.ts");
const id = "00000000-0000-4000-8000-000000000001";
function form() { const f = new FormData(); f.set("propertyId", id); f.set("expectedDescription", "Before"); f.set("description", "After"); return f; }

test("client directory and description edits require an administrator", async () => {
  authorized = false; requests = [];
  try {
    await assert.rejects(getAdminClients(), /ADMIN_REQUIRED/);
    await assert.rejects(updatePropertyDescription(form()), /ADMIN_REQUIRED/);
    assert.equal(requests.length, 0);
  } finally { authorized = true; }
});

test("client directory loads provider accounts with their own properties", async () => {
  requests = [];
  assert.deepEqual(await getAdminClients({q:"Owner",page:"2"}), { rows: [], page:2, more:false,q:"Owner",state:"" });
  assert.equal(requests[0].path,"rpc/search_directory");
  assert.equal(JSON.parse(requests[0].options.body).p_offset,12);
  assert.match(requests[1].path, /providers\?/);
  assert.match(requests[1].path, /properties\(id,name,area,publication_status,verification_status\)/);
});

test("description edits carry the expected value and actor to the audited operation", async () => {
  requests = [];
  await assert.rejects(updatePropertyDescription(form()), /REDIRECT:.*message=/);
  assert.equal(requests[0].path, "rpc/admin_update_property_description");
  assert.deepEqual(JSON.parse(requests[0].options.body), { p_property_id: id, p_expected_description: "Before", p_description: "After", p_actor_email: "admin@example.test" });
});

test("description update failures do not expose database errors", async () => {
  fail = true;
  try { await assert.rejects(updatePropertyDescription(form()), (error) => /REDIRECT:.*error=/.test(error.message) && !/private database/.test(error.message)); }
  finally { fail = false; }
});
