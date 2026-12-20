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
let calls = [];
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
mock.module(file("src/lib/data/admin.ts"), {
  namedExports: { requireAdmin: async () => { if (!authorized) throw new Error("forbidden"); } },
});
mock.module(file("src/lib/admin/rest.ts"), { namedExports: { adminRest: async (...args) => (await import("../src/lib/supabase/secret-rest.ts")).supabaseSecretRest(...args) } });
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: { supabaseSecretRest: async (...args) => { calls.push(args); return 3; } },
});
const { registerProposedRoomRange, registerPhysicalRoomBatch } = await import("../src/app/admin/inventory/actions.ts");

function form() {
  const data = new FormData();
  data.set("submissionId", "11111111-1111-4111-8111-111111111111");
  data.set("roomTypeId", "22222222-2222-4222-8222-222222222222");
  data.set("rangeIndex", "0");
  data.set("occupancyArrangement", "shared");
  data.set("maxOccupancy", "2");
  data.append("featureKeys", "wifi");
  return data;
}

test("only an authorized admin can confirm a proposed room range", async () => {
  calls = [];
  authorized = false;
  await assert.rejects(registerProposedRoomRange(form()), /forbidden/);
  authorized = true;
  const invalid = form();
  invalid.set("maxOccupancy", "21");
  await assert.rejects(registerProposedRoomRange(invalid), /capacity/);
  assert.equal(calls.length, 0);
});

test("registers the selected proposal with verified capacity, not client-supplied room codes", async () => {
  calls = [];
  const data = form();
  data.set("roomCode", "ignored");
  await assert.rejects(registerProposedRoomRange(data), /verified\+physical\+rooms/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "rpc/register_proposed_room_range");
  assert.deepEqual(JSON.parse(calls[0][1].body), {
    p_submission_id: "11111111-1111-4111-8111-111111111111",
    p_range_index: 0,
    p_room_type_id: "22222222-2222-4222-8222-222222222222",
    p_occupancy_arrangement: "shared",
    p_max_occupancy: 2,
    p_feature_keys: ["wifi"],
  });
});

test("registers several explicitly named rooms in one authorized operation", async () => {
  const data = form(); data.set("roomCodes", "A01\nA02\nA03"); data.set("operationalStatus", "available");
  calls = []; authorized = false;
  await assert.rejects(registerPhysicalRoomBatch(data), /forbidden/);
  authorized = true;
  await assert.rejects(registerPhysicalRoomBatch(data), /3\+rooms\+registered/);
  assert.equal(calls[0][0], "rpc/register_verified_room_batch");
  assert.deepEqual(JSON.parse(calls[0][1].body).p_room_codes, ["A01", "A02", "A03"]);
});

test("rejects duplicate room names before making a database request", async () => {
  const data = form(); data.set("roomCodes", "A01\na01"); data.set("operationalStatus", "available");
  calls = [];
  await assert.rejects(registerPhysicalRoomBatch(data), /unique\+room\+names/);
  assert.equal(calls.length, 0);
});
