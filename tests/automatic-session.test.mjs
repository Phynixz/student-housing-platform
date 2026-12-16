import assert from "node:assert/strict";
import test from "node:test";

import { selectAutomaticSession } from "../src/lib/booking/automatic-session.ts";

const session = (id, university_id, starts_on, ends_on) => ({
  id, university_id, name: id, starts_on, ends_on,
});

test("chooses the earliest-ending unexpired period for the property institution", () => {
  const sessions = [
    session("later", "uni", "2027-01-01", "2028-01-01"),
    session("earlier", "uni", "2026-01-01", "2027-01-01"),
    session("expired", "uni", "2024-01-01", "2026-01-01"),
    session("other", "other", "2026-01-01", "2026-12-30"),
  ];
  assert.equal(selectAutomaticSession(sessions, "uni", "2026-12-13")?.id, "earlier");
  assert.equal(selectAutomaticSession(sessions, "missing", "2026-12-13"), null);
});

test("uses a stable tie break for periods ending on the same day", () => {
  const sessions = [
    session("b", "uni", "2026-02-01", "2027-01-01"),
    session("a", "uni", "2026-01-01", "2027-01-01"),
  ];
  assert.equal(selectAutomaticSession(sessions, "uni", "2026-12-13")?.id, "a");
});
