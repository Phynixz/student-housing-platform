import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const reactUrl = import.meta.resolve("react");
const mocks = {
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "@/app/book/payment-actions": "export async function preparePaymentSummary() {} export async function startExactRoomPayment() {}",
  "@/components/booking/CheckoutHoldTimer": "export default function Timer() { return null; }",
  "@/components/ui/ActionSubmitButton": `import {createElement} from "${reactUrl}"; export default function Button({children}) { return createElement("button",null,children); }`,
  "@/lib/data/exact-room-checkouts": "export function formatKobo(value) {return `₦${(value/100).toFixed(2)}`}",
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in mocks) return { url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) return { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText };
    return nextLoad(url, context);
  },
});
const { default: CheckoutPanel } = await import("../src/components/booking/CheckoutPanel.tsx");
const booking = { booking_id: "booking", property_name: "HJoy", room_type_name: "Studio", room_code: "A01", session_name: "2027/2028", status: "held", hold_expires_at: "2027-01-01T00:00:00Z", payment_started_at: null };
const summary = { status: "available", obligation: { id: "obligation", amount_kobo: 2550250, fee_snapshot: [{ label: "Rent", amount_kobo: 2500000 }, { label: "Service", amount_kobo: 50250 }] } };
const render = (overrides = {}) => renderToStaticMarkup(React.createElement(CheckoutPanel, { booking, email: "student@example.test", summary, checkoutAvailable: true, canPay: true, canPrepare: true, testMode: false, error: false, ...overrides }));

test("checkout shows the exact room and stored annual charges without collecting card details", () => {
  const html = render();
  assert.match(html, /HJoy/); assert.match(html, /A01/); assert.match(html, /2027\/2028/);
  assert.match(html, /Rent/); assert.match(html, /Service/); assert.match(html, /25502\.50/);
  assert.match(html, /Proceed to payment/); assert.match(html, /name="obligationId"/);
  assert.doesNotMatch(html, /Paystack/);
  assert.doesNotMatch(html, /cc-number|cc-csc|card-number|name="amount"/);
});

test("checkout shows a disabled payment button while unavailable or in a nonpayable state", () => {
  for (const overrides of [{ checkoutAvailable: false }, { canPay: false }]) {
    const html = render(overrides);
    assert.match(html, /<button[^>]*disabled[^>]*>Proceed to payment/);
    assert.match(html, /id="payment-unavailable"/);
    assert.doesNotMatch(html, /name="obligationId"/);
  }
  assert.match(render({ testMode: true }), /Test payment mode/);
});

test("checkout can prepare a summary but does not invent one", () => {
  const html = render({ summary: { status: "available", obligation: null }, error: true });
  assert.match(html, /Prepare payment summary/); assert.match(html, /could not be prepared/);
  assert.doesNotMatch(html, /Proceed to payment|25502\.50/);
  assert.match(render({ summary: { status: "unavailable" } }), /temporarily unavailable/);
});

test("an expired hold explains how to book again without enabling payment", () => {
  const html = render({ booking: { ...booking, status: "expired" }, canPay: false });
  assert.match(html, /room hold has expired/i);
  assert.match(html, /href="\/explore"/);
  assert.match(html, /<button[^>]*disabled[^>]*>Proceed to payment/);
  assert.doesNotMatch(html, /name="obligationId"/);
});
