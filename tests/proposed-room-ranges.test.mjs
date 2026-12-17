import assert from "node:assert/strict";
import test from "node:test";

import { parseProposedRoomRanges } from "../src/lib/provider/proposed-room-ranges.ts";

function form(ranges) {
  const data = new FormData();
  for (const range of ranges) {
    data.append("roomRangePrefix", range.prefix);
    data.append("roomRangeStart", range.start);
    data.append("roomRangeEnd", range.end);
  }
  return data;
}

test("accepts multiple numbered ranges without creating physical rooms", () => {
  assert.deepEqual(parseProposedRoomRanges(form([
    { prefix: "A-", start: "1", end: "3" },
    { prefix: "B-", start: "1", end: "2" },
  ]), 5), {
    ranges: [
      { prefix: "A-", start: 1, end: 3, width: 1 },
      { prefix: "B-", start: 1, end: 2, width: 1 },
    ],
    error: null,
  });
});

test("preserves leading zeroes in room identifiers", () => {
  assert.deepEqual(parseProposedRoomRanges(form([
    { prefix: "A-", start: "001", end: "003" },
  ]), 3).ranges, [{ prefix: "A-", start: 1, end: 3, width: 3 }]);
});

test("rejects incomplete, overlapping or excessive proposals", () => {
  for (const [ranges, count] of [
    [[{ prefix: "A-", start: "1", end: "" }], 3],
    [[{ prefix: "A-", start: "1", end: "3" }, { prefix: "a-", start: "3", end: "4" }], 5],
    [[{ prefix: "", start: "1", end: "4" }], 3],
    [[{ prefix: "", start: "1", end: "501" }], 501],
  ]) {
    assert.ok(parseProposedRoomRanges(form(ranges), count).error);
  }
});

test("allows a landlord to omit room ranges", () => {
  assert.deepEqual(parseProposedRoomRanges(form([
    { prefix: "", start: "", end: "" },
  ]), 10), { ranges: [], error: null });
});
