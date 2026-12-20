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
    if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (specifier === "@/lib/booking/hold-request-key") {
      return nextResolve(file("src/lib/booking/hold-request-key.ts"), context);
    }
    if (specifier === "@/components/account/StudentAccountRoute") {
      return { url: "data:text/javascript,export%20default%20function%20StudentAccountRoute()%20%7B%7D", shortCircuit: true };
    }
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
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
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: async () => [] },
});
mock.module("next/link.js", {
  defaultExport: ({ href, children }) => React.createElement("a", { href }, children),
});
mock.module("next/navigation.js", {
  namedExports: { useRouter: () => ({ refresh() {} }) },
});

const { default: BookingHoldStatus } = await import("../src/components/booking/BookingHoldStatus.tsx");
const { default: StudentBookingList } = await import("../src/components/account/StudentBookingList.tsx");
const { default: StudentPaymentAttempts } = await import("../src/components/account/StudentPaymentAttempts.tsx");
const { default: StudentAccountOverview } = await import("../src/components/account/StudentAccountOverview.tsx");
const { default: PhysicalRoomSelection } = await import("../src/components/property/PhysicalRoomSelection.tsx");
const { canRecheckExactRoomPayment, canResumeExactRoomCheckout } = await import("../src/lib/data/exact-room-checkouts.ts");
const { default: StudentBookingsPage } = await import("../src/app/account/bookings/page.tsx");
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

test("an active hold offers checkout only when payment is available", () => {
  const html = renderToStaticMarkup(React.createElement(BookingHoldStatus, { booking, checkoutAvailable: true }));
  assert.match(html, /href="\/book\/checkout\?bookingId=booking"/);
  assert.match(html, /Continue to checkout/);
  assert.doesNotMatch(render(), /Continue to checkout/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(BookingHoldStatus, { booking: { ...booking, status: "expired" }, checkoutAvailable: true })), /Continue to checkout/);
});

test("room cards show kobo and do not claim checkout is universally unavailable", () => {
  const html = renderToStaticMarkup(React.createElement(PhysicalRoomSelection, {
    propertyId: "property", propertyName: "Test Cottage", propertySlug: "cottage",
    universityId: "university", sessionId: "session",
    rooms: [{ room_id: "room", room_type_id: "type", room_code: "P-01", occupancy_arrangement: "private", max_occupancy: 1, available_units: 1, feature_keys: [] }],
    roomTypes: [{ id: "type", name: "Suite", annualRent: 1000.5, fees: [
      { label: "Annual rent", amount: 1000.5, required: true },
      { label: "Utility", amount: 10.25, required: true },
    ] }],
  }));
  assert.match(html, /1,000\.50/);
  assert.match(html, /1,010\.75/);
  assert.doesNotMatch(html, /Payment checkout is not available yet/);
});

test("only an unverified pending checkout can be resumed", () => {
  const checkout = {
    initialization_status: "ready", gateway_status: null,
    tenant_booking_payment_attempts: { status: "pending" },
  };
  assert.equal(canResumeExactRoomCheckout(checkout), true);
  assert.equal(canResumeExactRoomCheckout({ ...checkout, tenant_booking_payment_attempts: { status: "uncertain" } }), false);
  assert.equal(canResumeExactRoomCheckout({ ...checkout, gateway_status: "pending" }), false);
  assert.equal(canResumeExactRoomCheckout({ ...checkout, initialization_status: "uncertain" }), false);
});

test("payment rechecking is available only for unresolved initialized checkouts", () => {
  const checkout = {
    initialization_status: "ready", gateway_status: "pending",
    tenant_booking_payment_attempts: { status: "uncertain" },
  };
  assert.equal(canRecheckExactRoomPayment(checkout, "payment_pending"), true);
  assert.equal(canRecheckExactRoomPayment({ ...checkout, initialization_status: "uncertain" }, "reconciliation_required"), true);
  assert.equal(canRecheckExactRoomPayment({ ...checkout, tenant_booking_payment_attempts: { status: "succeeded" } }, "paid_awaiting_allocation"), true);
  assert.equal(canRecheckExactRoomPayment({ ...checkout, initialization_status: "initializing" }, "payment_pending"), false);
  assert.equal(canRecheckExactRoomPayment({ ...checkout, tenant_booking_payment_attempts: { status: "failed" } }, "payment_failed"), false);
  assert.equal(canRecheckExactRoomPayment(checkout, "allocated"), false);
});

test("student booking list directs held bookings to status instead of claiming payment is unavailable", () => {
  const html = renderToStaticMarkup(React.createElement(StudentBookingList, {
    result: { status: "available", bookings: [{ ...booking, session_starts_on: "2027-01-01", session_ends_on: "2028-01-01" }] },
  }));
  assert.doesNotMatch(html, /Payment is not available yet/);
  assert.match(html, /book\/status\?bookingId=booking/);
});

test("booking route forwards payment verification feedback to the account workspace", () => {
  const searchParams = Promise.resolve({ error: "Verification could not be completed." });
  const page = StudentBookingsPage({ searchParams });
  assert.equal(page.props.searchParams, searchParams);
  assert.equal(page.props.section, "bookings");
});

test("expired holds offer a same-room retry without claiming an allocation", () => {
  const html = render({ status: "expired" });
  assert.match(html, /hold has expired/);
  assert.match(html, /physicalRoomId=room/);
  assert.match(html, /will not be substituted/);
});

test("verified failed payments release the hold and allow rechecking the same room", () => {
  const html = render({ status: "payment_failed", payment_started_at: "2026-01-01T00:00:00Z" });
  assert.match(html, /payment did not go through/i);
  assert.match(html, /no longer reserves capacity/i);
  assert.match(html, /physicalRoomId=room/);
  assert.match(html, /Check this room again/);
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

test("payment page shows the latest exact-room attempt without inventing receipts or amounts", () => {
  const entry = {
    ...booking, property_slug: "cottage", session_starts_on: "2027-01-01",
    session_ends_on: "2028-01-01", created_at: "2026-01-01T00:00:00Z",
    payment_reference: "test-reference", payment_status: "succeeded", status: "paid_awaiting_allocation",
    allocation_id: null,
  };
  const html = renderToStaticMarkup(React.createElement(StudentPaymentAttempts, {
    result: { status: "available", bookings: [entry, { ...entry, booking_id: "no-payment", payment_status: null }] },
  }));
  assert.match(html, /Latest room-booking payments/);
  assert.match(html, /test-reference/);
  assert.match(html, /succeeded/i);
  assert.match(html, /href="\/book\/status\?bookingId=booking"/);
  assert.doesNotMatch(html, /book\/status\?bookingId=no-payment/);
  assert.doesNotMatch(html, /download receipt|₦/i);
  const unavailable = renderToStaticMarkup(React.createElement(StudentPaymentAttempts, {
    result: { status: "unavailable" },
  }));
  assert.match(unavailable, /temporarily unavailable/i);
  assert.doesNotMatch(unavailable, /No room-booking payments/i);
});

test("payment history offers a receipt only for a server-verified successful checkout", () => {
  const entry = {
    ...booking, payment_reference: "dccr_test", payment_status: "succeeded",
    status: "paid_awaiting_allocation", allocation_id: null,
  };
  const checkout = {
    booking_id: "booking", reference: "dccr_test", gateway_status: "success",
    verified_at: "2026-01-01T10:00:00Z",
    tenant_booking_payment_attempts: { status: "succeeded" },
    exact_room_payment_obligations: { amount_kobo: 100075 },
  };
  const show = (value) => renderToStaticMarkup(React.createElement(StudentPaymentAttempts, {
    result: { status: "available", bookings: [entry] },
    checkouts: { status: "available", checkouts: [value] },
  }));
  assert.match(show(checkout), /View receipt/);
  assert.match(show(checkout), /1,000\.75/);
  assert.doesNotMatch(show({ ...checkout, verified_at: null }), /View receipt/);
  assert.doesNotMatch(show({ ...checkout, gateway_status: "pending" }), /View receipt/);
  assert.doesNotMatch(show({ ...checkout, tenant_booking_payment_attempts: { status: "uncertain" } }), /View receipt/);
});

test("student overview prioritizes an open booking over newer past bookings", () => {
  const html = renderToStaticMarkup(React.createElement(StudentAccountOverview, {
    name: "Ada",
    savedHomes: [],
    inspections: [],
    result: {
      status: "available",
      bookings: [
        { ...booking, booking_id: "expired", status: "expired" },
        { ...booking, booking_id: "active" },
      ],
    },
  }));
  assert.match(html, /Booking in progress/);
  assert.match(html, /\/book\/status\?bookingId=active/);
  assert.doesNotMatch(html, /bookingId=expired/);
});

test("student overview gives an actionable starting point with no housing activity", () => {
  const html = renderToStaticMarkup(React.createElement(StudentAccountOverview, {
    name: "Ada",
    savedHomes: [],
    inspections: [],
    result: { status: "available", bookings: [] },
  }));
  assert.match(html, /Find a room near campus/);
  assert.match(html, /href="\/explore"/);
});

test("tenant overview highlights a confirmed stay only while its session is relevant", () => {
  const renderOverview = (session_ends_on) => renderToStaticMarkup(React.createElement(StudentAccountOverview, {
    name: "Ada",
    savedHomes: [],
    inspections: [],
    result: {
      status: "available",
      bookings: [
        { ...booking, status: "allocated", allocation_id: "allocation", booking_id: "confirmed", session_ends_on },
        { ...booking, booking_id: "hold" },
      ],
    },
  }));
  assert.match(renderOverview("2099-01-01"), /Confirmed accommodation/);
  assert.doesNotMatch(renderOverview("2000-01-01"), /Confirmed accommodation/);
  assert.match(renderOverview("2000-01-01"), /Booking in progress/);
});

test("payment history lists every attempt and matches receipts by reference",()=>{
  const result={status:"available",bookings:[{...booking,payment_reference:"second",payment_status:"succeeded"}]};
  const history=["second","first"].map((provider_reference,i)=>({booking_id:booking.booking_id,provider_reference,status:i?"failed":"succeeded",created_at:"2026-01-01T00:00:00Z"}));
  const checkouts={status:"available",checkouts:[{booking_id:booking.booking_id,reference:"second",gateway_status:"success",verified_at:"2026-01-02T00:00:00Z",tenant_booking_payment_attempts:{status:"succeeded"},exact_room_payment_obligations:{amount_kobo:12300}}]};
  const html=renderToStaticMarkup(React.createElement(StudentPaymentAttempts,{result,history,checkouts}));
  assert.match(html,/first/);
  assert.match(html,/second/);
  assert.equal(html.match(/View receipt/g)?.length,1);
  assert.doesNotMatch(html,/receipt\?reference=first/);
});
