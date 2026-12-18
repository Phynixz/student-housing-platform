import assert from "node:assert/strict";
import { test } from "node:test";
import { roomProposalProgress } from "../src/lib/provider/room-proposal-progress.ts";

test("room proposal counts existing identifiers without losing leading zeroes", () => {
  const range = { prefix: "A-", start: 1, end: 3, width: 3 };
  assert.deepEqual(roomProposalProgress(range, new Set(["a-001", "a-003"])), {
    first: "A-001", last: "A-003", total: 3, registeredCount: 2,
  });
  assert.equal(roomProposalProgress(range, new Set(["a-001", "a-002", "a-003"])).registeredCount, 3);
});
