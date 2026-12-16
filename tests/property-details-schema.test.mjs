import assert from "node:assert/strict";
import test from "node:test";

import { fetchWithOptionalRoomCount } from "../src/lib/data/property-details-schema.ts";

const missingColumn = new Error(
  'Supabase authenticated request failed with status 400: {"code":"42703","details":null,"hint":null,"message":"column property_detail_submissions.reported_physical_room_count does not exist"}',
);

test("retries the same owned query without the unavailable column", async () => {
  const paths = [];
  const result = await fetchWithOptionalRoomCount(async (path) => {
    paths.push(path);
    if (paths.length === 1) throw missingColumn;
    return [{ id: "owned-submission" }];
  }, "property_detail_submissions?provider_id=eq.owner&select=id,reported_physical_room_count,status&limit=1");
  assert.deepEqual(paths, [
    "property_detail_submissions?provider_id=eq.owner&select=id,reported_physical_room_count,status&limit=1",
    "property_detail_submissions?provider_id=eq.owner&select=id,status&limit=1",
  ]);
  assert.deepEqual(result, {
    rows: [{ id: "owned-submission" }],
    roomCountAvailable: false,
  });
});

test("keeps the reported count when the schema supports it", async () => {
  const result = await fetchWithOptionalRoomCount(
    async () => [{ id: "owned-submission", reported_physical_room_count: 7 }],
    "property_detail_submissions?select=id,reported_physical_room_count",
  );
  assert.equal(result.roomCountAvailable, true);
  assert.deepEqual(result.rows, [
    { id: "owned-submission", reported_physical_room_count: 7 },
  ]);
});

test("reports the missing schema even when the owner has no submissions", async () => {
  let calls = 0;
  const result = await fetchWithOptionalRoomCount(async () => {
    calls += 1;
    if (calls === 1) throw missingColumn;
    return [];
  }, "property_detail_submissions?provider_id=eq.owner&select=id,reported_physical_room_count&limit=0");
  assert.deepEqual(result, { rows: [], roomCountAvailable: false });
});

test("does not suppress other query or permission errors", async () => {
  const error = new Error(
    'Supabase authenticated request failed with status 400: {"code":"42703","message":"column property_detail_submissions.status does not exist"}',
  );
  let calls = 0;
  await assert.rejects(
    fetchWithOptionalRoomCount(async () => {
      calls += 1;
      throw error;
    }, "property_detail_submissions?select=id,reported_physical_room_count"),
    error,
  );
  assert.equal(calls, 1);
});

test("does not treat a permission failure as a missing column", async () => {
  const error = new Error(
    'Supabase authenticated request failed with status 403: {"code":"42501","message":"permission denied for property_detail_submissions.reported_physical_room_count"}',
  );
  await assert.rejects(
    fetchWithOptionalRoomCount(async () => {
      throw error;
    }, "property_detail_submissions?select=id,reported_physical_room_count"),
    error,
  );
});

test("propagates failure of the fallback query", async () => {
  const failure = new Error("Authentication required.");
  let calls = 0;
  await assert.rejects(
    fetchWithOptionalRoomCount(async () => {
      calls += 1;
      throw calls === 1 ? missingColumn : failure;
    }, "property_detail_submissions?select=id,reported_physical_room_count"),
    failure,
  );
  assert.equal(calls, 2);
});
