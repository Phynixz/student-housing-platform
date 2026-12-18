import assert from "node:assert/strict";
import test from "node:test";

import { annualSessionWouldOverlap, selectAutomaticSession } from "../src/lib/booking/automatic-session.ts";

test("warns when the next annual session would overlap, including leap years", () => {
  assert.equal(annualSessionWouldOverlap("2027-01-19", "2028-11-29"), true);
  assert.equal(annualSessionWouldOverlap("2027-01-19", "2028-01-19"), false);
  assert.equal(annualSessionWouldOverlap("2028-02-29", "2029-03-01"), true);
  assert.equal(annualSessionWouldOverlap("2028-02-29", "2029-02-28"), false);
});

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
