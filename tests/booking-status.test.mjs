import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/booking/hold-request-key") {
      return nextResolve(file("src/lib/booking/hold-request-key.ts"), context);
    }
    if (specifier === "next/link" || specifier === "next/navigation") {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
          compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});
mock.module("next/link.js", {
  defaultExport: ({ href, children }) => React.createElement("a", { href }, children),
});
mock.module("next/navigation.js", {
  namedExports: { useRouter: () => ({ refresh() {} }) },
});

const { default: BookingHoldStatus } = await import("../src/components/booking/BookingHoldStatus.tsx");
const { default: StudentBookingList } = await import("../src/components/account/StudentBookingList.tsx");
const booking = {
  booking_id: "booking",
  property_id: "property",
  property_name: "Test Cottage",
  room_id: "room",
  room_code: "P-01",
  room_type_name: "Private",
  academic_session_id: "session",
  session_name: "2027 session",
  status: "held",
  hold_expires_at: "2027-01-01T10:00:00Z",
  payment_started_at: null,
};
const render = (overrides = {}) =>
  renderToStaticMarkup(React.createElement(BookingHoldStatus, { booking: { ...booking, ...overrides } }));

test("hold confirmation identifies the exact room and explains payment is unavailable", () => {
  const html = render();
  assert.match(html, /Test Cottage/);
  assert.match(html, /P-01/);
  assert.match(html, /Payment is not available yet/);
  assert.match(html, /Initial hold expiry/);
});

test("expired holds offer a same-room retry without claiming an allocation", () => {
  const html = render({ status: "expired" });
  assert.match(html, /hold has expired/);
  assert.match(html, /physicalRoomId=room/);
  assert.match(html, /will not be substituted/);
});

test("pending payments are protected despite an elapsed initial timer", () => {
  const html = render({
    status: "payment_pending",
    payment_started_at: "2026-01-01T00:00:00Z",
    hold_expires_at: "2026-01-01T00:05:00Z",
  });
  assert.match(html, /remains protected/);
  assert.doesNotMatch(html, /hold has expired/);
  assert.doesNotMatch(html, /Time remaining|Checking hold expiry/);
});

test("booking status does not claim allocation without a matching allocation record", () => {
  const missing = render({ status: "allocated", allocation_confirmed: false });
  assert.match(missing, /allocation could not be confirmed/);
  assert.doesNotMatch(missing, /booking is allocated/);
  assert.match(missing, /Allocation unconfirmed/);
  assert.match(render({ status: "allocated", allocation_confirmed: true }), /allocated to the exact room/);
});
test("dashboard confirms accommodation only when the exact allocation exists", () => {
  const entry = {
    ...booking, property_slug: "cottage", session_starts_on: "2027-01-01",
    session_ends_on: "2028-01-01", created_at: "2026-01-01T00:00:00Z",
    payment_reference: "test-reference", payment_status: "succeeded", status: "allocated",
  };
  const renderList = (allocation_id) => renderToStaticMarkup(React.createElement(StudentBookingList, {
    result: { status: "available", bookings: [{ ...entry, allocation_id }] },
  }));
  const missing = renderList(null);
  assert.match(missing, /Allocation could not be confirmed/);
  assert.doesNotMatch(missing, /Your exact room is confirmed/);
  const allocated = renderList("allocation");
  assert.match(allocated, /Your exact room is confirmed/);
  assert.match(allocated, /P-01/);
  assert.match(allocated, /test-reference/);
  assert.match(allocated, /book\/status\?bookingId=booking/);
});

test("dashboard distinguishes booking-history errors from an empty history", () => {
  const html = renderToStaticMarkup(React.createElement(StudentBookingList, { result: { status: "unavailable" } }));
  assert.match(html, /Booking history is temporarily unavailable/);
  assert.doesNotMatch(html, /have not created an exact-room hold/);
});
