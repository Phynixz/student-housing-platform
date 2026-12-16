import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    }
    return nextResolve(specifier, context);
  },
});

let rpcResponse = [];
let rpcError;
let calls = [];
let authenticatedCalls = [];
let account = { user: null, profile: null };
const property = {
  id: "property", slug: "home", name: "Home", area: "Malete",
  description: "Home", distance_label: null, verification_status: "verified",
  universities: { id: "university", name: "University" },
  room_types: [{ id: "room-type", name: "Private", annual_rent: 100, property_fees: [] }],
  property_images: [], property_amenities: [],
};
mock.module(file("src/lib/supabase/public-rest.ts"), {
  namedExports: {
    supabasePublicRest: async (path, options) => {
      calls.push({ path, options });
      if (path.startsWith("properties?")) return [property];
      if (rpcError) throw rpcError;
      return rpcResponse;
    },
  },
});
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: async (path, options) => {
    authenticatedCalls.push({ path, options });
    return rpcResponse;
  } },
});
mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => account },
});
mock.module(file("src/lib/data/public-property-details.ts"), {
  namedExports: { getApprovedPropertyDetails: async () => null },
});
mock.module(file("src/lib/property-images.ts"), {
  namedExports: { propertyImagePublicUrl: (path) => path },
});

const { getPublishedProperties, getPublishedPropertyBySlug, getRoomInventorySummary, getAvailablePhysicalRooms, RoomInventoryUnavailableError } =
  await import("../src/lib/data/public-properties.ts");
const { getOpenAcademicSessionOptions } = await import("../src/lib/data/academic-session-options.ts");

test("inventory RPC request and response match the checked-in SQL contract", async () => {
  rpcError = undefined;
  calls = [];
  rpcResponse = [{
    room_type_id: "room-type", total_rooms: 3, available_rooms: 2,
    verified_capacity: 1, availability_updated_at: "2026-12-03T00:00:00Z",
  }];
  const result = await getPublishedProperties("session");
  assert.equal(result.status, "available");
  assert.equal(result.properties[0].availableRooms, 2);
  assert.equal(result.properties[0].roomTypes[0].capacity, 1);
  const rpc = calls.find((call) => call.path === "rpc/get_public_room_inventory_summary");
  assert.equal(rpc.options.method, "POST");
  const params = JSON.parse(rpc.options.body);
  assert.deepEqual(params, { p_property_ids: ["property"], p_academic_session_id: "session" });

  const sql = readFileSync(resolve("supabase/migrations/202611300003_add_verified_room_occupancy.sql"), "utf8");
  const definition = sql.match(/create or replace function public\.get_public_room_inventory_summary\(([\s\S]*?)\)\s*returns table\s*\(([\s\S]*?)\)/i);
  assert.ok(definition);
  assert.match(definition[1], /p_property_ids\s+uuid\[\]\s+default\s+null/i);
  assert.match(definition[1], /p_academic_session_id\s+uuid\s+default\s+null/i);
  assert.deepEqual(
    [...definition[2].matchAll(/(\w+)\s+(uuid|integer|timestamptz)/gi)].map((match) => match[1]),
    Object.keys(rpcResponse[0]),
  );
  assert.match(sql, /grant execute on function public\.get_public_room_inventory_summary\(uuid\[\], uuid\)\s+to anon, authenticated, service_role/i);
});

test("missing RPC produces an explicit unavailable state, not zero or legacy counts", async () => {
  rpcError = new Error('Supabase request failed with status 404: {"code":"PGRST202"}');
  calls = [];
  assert.deepEqual(await getPublishedProperties(), { status: "inventory_unavailable" });
  assert.equal(calls.filter((call) => call.path.startsWith("rpc/")).length, 1);
  await assert.rejects(getPublishedPropertyBySlug("home"), RoomInventoryUnavailableError);
});

test("other errors remain visible and are not treated as missing inventory", async () => {
  rpcError = new Error('Supabase request failed with status 500: {"code":"XX000"}');
  await assert.rejects(getPublishedProperties(), /XX000/);
  rpcError = undefined;
});

test("public browsing retains published listing details when inventory is unavailable", async () => {
  rpcError = new Error('Supabase request failed with status 404: {"code":"PGRST202"}');
  try {
    const result = await getPublishedProperties(undefined, { allowMissingInventory: true });
    assert.equal(result.status, "available");
    assert.equal(result.properties[0].inventoryUnavailable, true);
    assert.equal(result.properties[0].roomTypes[0].annualRent, 100);
    const details = await getPublishedPropertyBySlug("home", "session", { allowMissingInventory: true });
    assert.equal(details.inventoryUnavailable, true);
    assert.equal(details.name, "Home");
    await assert.rejects(getPublishedPropertyBySlug("home", "session"), RoomInventoryUnavailableError);
  } finally {
    rpcError = undefined;
  }
});

test("no properties requires no inventory request", async () => {
  calls = [];
  assert.deepEqual(await getRoomInventorySummary([]), []);
  assert.equal(calls.length, 0);
});

test("anonymous discovery requests open sessions and exact rooms for one property", async () => {
  calls = [];
  account = { user: null, profile: null };
  rpcResponse = [{ id: "session", university_id: "university" }];
  assert.equal((await getOpenAcademicSessionOptions("university")).status, "available");
  assert.deepEqual(JSON.parse(calls[0].options.body), { p_university_id: "university" });
  assert.equal(calls[0].path, "rpc/get_public_open_academic_sessions");

  rpcResponse = [{ room_id: "room", available_units: 1 }];
  assert.deepEqual(await getAvailablePhysicalRooms("session", "property", false), rpcResponse);
  assert.equal(calls[1].path, "rpc/get_public_available_physical_rooms");
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    p_academic_session_id: "session", p_property_id: "property",
  });
});

test("students retain existing authenticated inventory access before migration", async () => {
  authenticatedCalls = [];
  account = { user: { id: "student" }, profile: { role: "student" } };
  await getOpenAcademicSessionOptions("university");
  await getAvailablePhysicalRooms("session", "property", true);
  assert.match(authenticatedCalls[0].path, /^academic_sessions\?/);
  assert.equal(authenticatedCalls[1].path, "rpc/get_available_physical_rooms");
  assert.deepEqual(JSON.parse(authenticatedCalls[1].options.body).p_property_ids, ["property"]);
});

test("missing public discovery functions show an unavailable state", async () => {
  account = { user: null, profile: null };
  rpcError = new Error('Supabase request failed with status 404: {"code":"PGRST202"}');
  assert.deepEqual(await getOpenAcademicSessionOptions("university"), { status: "migration_unavailable" });
  await assert.rejects(getAvailablePhysicalRooms("session", "property", false), RoomInventoryUnavailableError);
  rpcError = undefined;
});
