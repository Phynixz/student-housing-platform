import assert from "node:assert/strict";
import { test } from "node:test";
import { generateRoomNumbers } from "../src/lib/admin/room-numbers.ts";

test("generates numbered rooms with the chosen prefix and leading zeroes", () => {
  assert.deepEqual(generateRoomNumbers("A", "01", "03").codes, ["A01", "A02", "A03"]);
  assert.deepEqual(generateRoomNumbers("B-", "9", "11").codes, ["B-9", "B-10", "B-11"]);
});

test("rejects overlaps, invalid ranges and more than 500 rooms", () => {
  assert.ok(generateRoomNumbers("A", "01", "03", ["a02"]).error);
  assert.ok(generateRoomNumbers("", "10", "9").error);
  assert.ok(generateRoomNumbers("", "1", "501").error);
  assert.ok(generateRoomNumbers("", "0", "1").error);
});
