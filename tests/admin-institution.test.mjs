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
mock.module(file("src/lib/admin/rest.ts"), { namedExports: { adminRest: async (...args) => (await import("../src/lib/supabase/secret-rest.ts")).supabaseSecretRest(...args) } });
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: { supabaseSecretRest: (...args) => request(...args) },
});
mock.module(file("src/lib/supabase/public-rest.ts"), {
  namedExports: { supabasePublicRest: (...args) => publicRequest(...args) },
});
const { createInstitution, updateAcademicSessionDates, setSessionAutomation, renamePhysicalRoom } = await import("../src/app/admin/inventory/actions.ts");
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

function sessionForm() {
  const data = new FormData();
  data.set("sessionId", "11111111-1111-4111-8111-111111111111");
  data.set("expectedStartsOn", "2027-01-19"); data.set("expectedEndsOn", "2028-11-29");
  data.set("startsOn", "2027-01-19"); data.set("endsOn", "2027-12-01");
  return data;
}

test("session dates require admin access, valid dates and the original values", async () => {
  authorized = false; request = () => { throw new Error("must not write"); };
  await assert.rejects(updateAcademicSessionDates(sessionForm()), /forbidden/);
  authorized = true;
  const invalid = sessionForm(); invalid.set("endsOn", "2027-01-01");
  await assert.rejects(updateAcademicSessionDates(invalid), /REDIRECT:.*error=/);
  let saved;
  request = async (path, options) => { saved = { path, body: JSON.parse(options.body) }; return "11111111-1111-4111-8111-111111111111"; };
  await assert.rejects(updateAcademicSessionDates(sessionForm()), /Session\+dates\+updated/);
  assert.equal(saved.path, "rpc/update_academic_session_dates");
  assert.equal(saved.body.p_expected_ends_on, "2028-11-29");
  assert.equal(saved.body.p_ends_on, "2027-12-01");
});

test("booked session date changes are explained without database details", async () => {
  request = async () => { throw new Error('{"code":"P0001","message":"Academic session institution and dates cannot change after a booking references the session."}'); };
  await assert.rejects(updateAcademicSessionDates(sessionForm()), (error) => /has\+bookings/.test(error.message) && !/P0001/.test(error.message));
});

test("automatic renewal can be enabled only by an admin", async () => {
  const formData = sessionForm(); formData.set("automatic", "true");
  authorized = false;
  await assert.rejects(setSessionAutomation(formData), /forbidden/);
  authorized = true;
  let saved;
  request = async (path, options) => { saved = { path, body: JSON.parse(options.body) }; return "11111111-1111-4111-8111-111111111111"; };
  await assert.rejects(setSessionAutomation(formData), /Automatic\+session\+updates\+enabled/);
  assert.equal(saved.path, "rpc/set_academic_session_automation");
  assert.equal(saved.body.p_automatic, true);
});

test("renaming a room requires admin access and preserves the property context", async () => {
  const data = new FormData();
  data.set("roomId", "11111111-1111-4111-8111-111111111111");
  data.set("propertyId", "22222222-2222-4222-8222-222222222222");
  data.set("expectedCode", "A01"); data.set("roomCode", "A02");
  authorized = false;
  await assert.rejects(renamePhysicalRoom(data), /forbidden/);
  authorized = true;
  let saved;
  request = async (path, options) => { saved = { path, body: JSON.parse(options.body) }; return data.get("roomId"); };
  await assert.rejects(renamePhysicalRoom(data), /propertyId=22222222/);
  assert.equal(saved.path, "rpc/rename_property_room");
  assert.equal(saved.body.p_expected_code, "A01");
  assert.equal(saved.body.p_code, "A02");
});
