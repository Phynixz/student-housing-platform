import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(file(`src/${specifier.slice(2)}.ts`), context);
  if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
  return next(specifier, context);
} });
mock.module(file("src/lib/supabase/authenticated-rest.ts"), { namedExports: { supabaseAuthenticatedRest: async () => [] } });
mock.module(file("src/lib/supabase/secret-rest.ts"), { namedExports: { supabaseSecretRest: async () => [
  { id: "new", property_id: "property", reported_physical_room_count: 5, proposed_room_ranges: [] },
  { id: "old", property_id: "property", reported_physical_room_count: 5, proposed_room_ranges: [{ prefix: "", start: 1, end: 5, width: 1 }] },
] } });
const { getApprovedRoomRanges } = await import("../src/lib/data/proposed-room-ranges.ts");

test("latest approved property remains visible even when no room numbers were proposed", async () => {
  const result = await getApprovedRoomRanges();
  assert.equal(result.available, true);
  assert.deepEqual(result.submissions.map((row) => row.id), ["new"]);
  assert.equal(result.submissions[0].reported_physical_room_count, 5);
  assert.deepEqual(result.submissions[0].proposed_room_ranges, []);
});
