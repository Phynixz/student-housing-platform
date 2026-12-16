import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/navigation") return nextResolve("next/navigation.js", context);
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
});

let authorized = true;
let request;
let publicRequest;
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
mock.module(file("src/lib/data/admin.ts"), {
  namedExports: { requireAdmin: async () => { if (!authorized) throw new Error("forbidden"); } },
});
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: { supabaseSecretRest: (...args) => request(...args) },
});
mock.module(file("src/lib/supabase/public-rest.ts"), {
  namedExports: { supabasePublicRest: (...args) => publicRequest(...args) },
});
const { createInstitution } = await import("../src/app/admin/inventory/actions.ts");
const { getUniversities, getUniversityBySlug } = await import("../src/lib/data/universities.ts");

function form() {
  const data = new FormData();
  data.set("institutionName", "Example University");
  data.set("city", "Malete");
  data.set("state", "Kwara");
  return data;
}

test("institution creation requires admin authorization and valid details", async () => {
  request = () => { throw new Error("must not write"); };
  authorized = false;
  await assert.rejects(createInstitution(form()), /forbidden/);
  authorized = true;
  const invalid = form();
  invalid.set("city", " ");
  await assert.rejects(createInstitution(invalid), /REDIRECT:.*error=/);
});

test("institution creation saves usable reference data and reports duplicate slugs", async () => {
  let saved;
  request = async (path, options) => { saved = { path, options }; };
  await assert.rejects(createInstitution(form()), /Institution\+added/);
  assert.equal(saved.path, "universities");
  assert.equal(saved.options.method, "POST");
  assert.equal(saved.options.prefer, "return=representation");
  assert.deepEqual(JSON.parse(saved.options.body), {
    name: "Example University", slug: "example-university", city: "Malete", state: "Kwara",
  });
  request = async () => { throw new Error('{"code":"23505","message":"duplicate key"}'); };
  await assert.rejects(createInstitution(form()), /already\+exists/);
});

test("institution selectors do not retain stale cached reference data after creation", async () => {
  const calls = [];
  publicRequest = async (...args) => { calls.push(args); return []; };
  await getUniversities();
  await getUniversityBySlug("example-university");
  assert.ok(calls.every(([, options]) => options.cache === "no-store"));
});
