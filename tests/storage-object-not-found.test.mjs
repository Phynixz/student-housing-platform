import assert from "node:assert/strict";
import test from "node:test";

import { isMissingStorageObject } from "../src/lib/supabase/storage-object-not-found.ts";

test("recognizes Supabase's 400 response for a missing object", async () => {
  const response = Response.json(
    { statusCode: "404", error: "not_found", message: "Object not found" },
    { status: 400 },
  );
  assert.equal(await isMissingStorageObject(response), true);
});

test("continues to recognize a 404 response", async () => {
  assert.equal(await isMissingStorageObject(new Response(null, { status: 404 })), true);
});

test("does not mistake another 400 storage error for a missing object", async () => {
  const response = Response.json(
    { statusCode: "404", error: "not_found", message: "Bucket not found" },
    { status: 400 },
  );
  assert.equal(await isMissingStorageObject(response), false);
});

test("does not suppress permission failures or malformed responses", async () => {
  assert.equal(await isMissingStorageObject(new Response(null, { status: 403 })), false);
  assert.equal(await isMissingStorageObject(new Response("bad json", { status: 400 })), false);
});
