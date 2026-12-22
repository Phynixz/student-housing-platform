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

const calls = [];
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
mock.module(file("src/lib/data/landlord-auth.ts"), {
  namedExports: { requireLandlord: async () => ({ provider: { id: "provider" } }) },
});
mock.module(file("src/lib/data/property-details.ts"), {
  namedExports: {
    isReportedPhysicalRoomCountAvailable: async () => true,
    getEditablePropertyDetailSubmission: async () => ({ photo_paths: [] }),
  },
});
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: async (...args) => { calls.push(args); return "33333333-3333-4333-8333-333333333333"; } },
});
const { savePropertyDetails } = await import("../src/app/provider/properties/details-actions.ts");

function form() {
  const data = new FormData();
  data.set("propertyId", "11111111-1111-4111-8111-111111111111");
  data.set("submissionId", "33333333-3333-4333-8333-333333333333");
  data.set("reportedPhysicalRoomCount", "3");
  data.set("roomTypeName", "Private");
  data.set("annualRent", "200000");
  data.set("roomRangesFeature", "1");
  data.append("roomRangePrefix", "A-");
  data.append("roomRangeStart", "001");
  data.append("roomRangeEnd", "003");
  return data;
}

test("saves the proposed ranges atomically with the landlord draft", async () => {
  calls.length = 0;
  await assert.rejects(savePropertyDetails({ error: null }, form()), /REDIRECT:/);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "rpc/save_property_details_with_room_ranges");
  assert.deepEqual(JSON.parse(calls[0][1].body).p_room_ranges, [
    { prefix: "A-", start: 1, end: 3, width: 3 },
  ]);
});

test("invalid ranges do not save or submit the draft", async () => {
  calls.length = 0;
  const data = form();
  data.set("roomRangeEnd", "004");
  data.set("intent", "submit");
  const result = await savePropertyDetails({ error: null }, data);
  assert.match(result.error, /room ranges/i);
  assert.equal(calls.length, 0);
});

test("a landlord can save a draft but cannot submit it without a contact number", async () => {
  calls.length = 0;
  const data = form();
  data.set("intent","submit");
  assert.match((await savePropertyDetails({},data)).error,/phone number/);
  assert.equal(calls.length,0);
});
