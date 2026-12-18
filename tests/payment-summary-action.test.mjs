import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    if (specifier === "next/navigation") return nextResolve("next/navigation.js", context);
    return nextResolve(specifier, context);
  },
});

const bookingId = "90000000-0000-4000-8000-000000000001";
let account = { user: { id: "student" }, profile: { role: "student" } };
let prepare;
let bookingLookup = async () => null;
let obligationLookup = async () => ({ status: "unavailable" });
let beginCheckout = async () => { throw new Error("unexpected checkout"); };
mock.module(file("src/lib/data/account.ts"), {
  namedExports: { getCurrentAccount: async () => account },
});
mock.module(file("src/lib/data/payment-obligations.ts"), {
  namedExports: {
    prepareExactRoomPaymentObligation: (...args) => prepare(...args),
    getExactRoomPaymentObligation: (...args) => obligationLookup(...args),
  },
});
mock.module(file("src/lib/data/room-bookings.ts"), {
  namedExports: { getExactRoomBooking: (...args) => bookingLookup(...args) },
});
mock.module(file("src/lib/payments/exact-room.ts"), {
  namedExports: { beginExactRoomCheckout: (...args) => beginCheckout(...args) },
});
mock.module("next/navigation.js", {
  namedExports: { redirect: (url) => { throw new Error(`REDIRECT:${url}`); } },
});
const { preparePaymentSummary, startExactRoomPayment } = await import("../src/app/book/payment-actions.ts");

function form(id = bookingId) {
  const data = new FormData();
  data.set("bookingId", id);
  data.set("amount", "1");
  return data;
}

test("only passes the validated booking ID to the server-side quote", async () => {
  const calls = [];
  prepare = async (...args) => { calls.push(args); };
  await assert.rejects(preparePaymentSummary(form()), /REDIRECT:\/book\/status\?bookingId=/);
  assert.deepEqual(calls, [[bookingId]]);
});

test("checkout preparation returns to the checkout without trusting a client-supplied destination", async () => {
  prepare = async () => {};
  const data = form(); data.set("returnTo", "checkout");
  await assert.rejects(preparePaymentSummary(data), /REDIRECT:\/book\/checkout\?bookingId=/);
  data.set("returnTo", "https://example.invalid");
  await assert.rejects(preparePaymentSummary(data), /REDIRECT:\/book\/status\?bookingId=/);
});

test("rejects invalid booking IDs and non-students before preparing a quote", async () => {
  prepare = () => { throw new Error("quote must not be called"); };
  await assert.rejects(preparePaymentSummary(form("invalid")), /REDIRECT:\/account\/bookings/);
  account = { user: { id: "provider" }, profile: { role: "provider" } };
  await assert.rejects(preparePaymentSummary(form()), /REDIRECT:\/login/);
  account = { user: { id: "student" }, profile: { role: "student" } };
});

test("surfaces quote errors instead of claiming a summary was prepared", async () => {
  prepare = async () => { throw new Error("database error"); };
  await assert.rejects(preparePaymentSummary(form()), /paymentSummary=error/);
});

test("checkout uses the authenticated owner and existing obligation, ignoring browser prices", async () => {
  const obligationId = "91000000-0000-4000-8000-000000000001";
  account = { user: { id: "student", email: "student@example.test" }, profile: { role: "student" } };
  bookingLookup = async () => ({ booking_id: bookingId });
  obligationLookup = async () => ({ status: "available", obligation: { id: obligationId } });
  const calls = [];
  beginCheckout = async (...args) => { calls.push(args); return { status: "ready", authorizationUrl: "https://checkout.paystack.com/example" }; };
  const data = form();
  data.set("obligationId", obligationId);
  data.set("studentId", "someone-else");
  await assert.rejects(startExactRoomPayment(data), /REDIRECT:https:\/\/checkout\.paystack\.com/);
  assert.deepEqual(calls, [[bookingId, obligationId, "student", "student@example.test"]]);
});

test("checkout rejects a different obligation without calling the gateway", async () => {
  account = { user: { id: "student", email: "student@example.test" }, profile: { role: "student" } };
  bookingLookup = async () => ({ booking_id: bookingId });
  obligationLookup = async () => ({ status: "available", obligation: { id: "other" } });
  beginCheckout = async () => { throw new Error("must not start checkout"); };
  const data = form();
  data.set("obligationId", "91000000-0000-4000-8000-000000000001");
  await assert.rejects(startExactRoomPayment(data), /checkout=error/);
});

test("unexpected gateway errors do not expose credentials in redirects or logs", async () => {
  const obligationId = "91000000-0000-4000-8000-000000000001";
  account = { user: { id: "student", email: "student@example.test" }, profile: { role: "student" } };
  bookingLookup = async () => ({ booking_id: bookingId });
  obligationLookup = async () => ({ status: "available", obligation: { id: obligationId } });
  beginCheckout = async () => { throw new Error("credential-sentinel"); };
  const data = form(); data.set("obligationId", obligationId);
  const logged = []; const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await assert.rejects(startExactRoomPayment(data), (error) => /checkout=error/.test(error.message) && !error.message.includes("credential-sentinel"));
    assert.doesNotMatch(JSON.stringify(logged), /credential-sentinel/);
  } finally { console.error = original; }
});
