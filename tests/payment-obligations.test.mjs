import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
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
    if (specifier === "next/link") return nextResolve("next/link.js", context);
    if (specifier === "@/app/book/payment-actions") return nextResolve(file("src/app/book/payment-actions.ts"), context);
    if (specifier === "@/components/ui/ActionSubmitButton") return nextResolve(file("src/components/ui/ActionSubmitButton.tsx"), context);
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(readFileSync(new URL(url), "utf8"), {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext },
      }).outputText,
    };
    return nextLoad(url, context);
  },
});

let handler;
mock.module(file("src/lib/supabase/authenticated-rest.ts"), {
  namedExports: { supabaseAuthenticatedRest: (...args) => handler(...args) },
});
mock.module(file("src/app/book/payment-actions.ts"), {
  namedExports: { preparePaymentSummary: async () => {}, startExactRoomPayment: async () => {} },
});
mock.module("next/link.js", {
  defaultExport: ({ href, children }) => React.createElement("a", { href }, children),
});
const { getExactRoomPaymentObligation, prepareExactRoomPaymentObligation } =
  await import("../src/lib/data/payment-obligations.ts");
const { default: ExactRoomPaymentSummary } = await import("../src/components/booking/ExactRoomPaymentSummary.tsx");

test("loads only the requested booking's authenticated obligation", async () => {
  const obligation = { booking_id: "booking", amount_kobo: 10250075, currency: "NGN", fee_snapshot: [] };
  handler = async (path) => {
    assert.match(path, /^exact_room_payment_obligations\?booking_id=eq\.booking/);
    return [obligation];
  };
  assert.deepEqual(await getExactRoomPaymentObligation("booking"), { status: "available", obligation });
});

test("distinguishes an unapplied schema from other database failures", async () => {
  handler = async () => { throw new Error('{"code":"PGRST205"}'); };
  assert.deepEqual(await getExactRoomPaymentObligation("booking"), { status: "unavailable" });
  handler = async () => { throw new Error('{"code":"42501"}'); };
  await assert.rejects(getExactRoomPaymentObligation("booking"), /42501/);
});

test("prepares the quote using only the booking identifier", async () => {
  handler = async (path, options) => {
    assert.equal(path, "rpc/prepare_exact_room_payment_obligation");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { p_booking_id: "booking" });
    return {};
  };
  await prepareExactRoomPaymentObligation("booking");
});

test("shows the immutable annual total and charges with kobo, without offering checkout", () => {
  const html = renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, {
    bookingId: "booking", canPrepare: true, error: false,
    summary: { status: "available", obligation: {
      fee_snapshot: [{ label: "Annual rent", amount_kobo: 10000000 }, { label: "Utility", amount_kobo: 250075 }],
      amount_kobo: 10250075,
    } },
  }));
  assert.match(html, /Annual rent/);
  assert.match(html, /Utility/);
  assert.match(html, /102,500\.75/);
  assert.match(html, /Checkout is not available yet/);
  assert.doesNotMatch(html, /Review payment/);
});

test("does not offer a quote for an expired hold or missing schema", () => {
  for (const summary of [{ status: "unavailable" }, { status: "available", obligation: null }]) {
    const html = renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, {
      bookingId: "booking", canPrepare: false, error: false, summary,
    }));
    assert.doesNotMatch(html, /Review payment/);
  }
});

test("offers checkout only after a stored obligation and explicit enablement", () => {
  const props = {
    bookingId: "booking", canPrepare: true, error: false,
    summary: { status: "available", obligation: {
      id: "obligation", fee_snapshot: [], amount_kobo: 100075,
    } },
  };
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, props)), /Continue to checkout/);
  const html = renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, { ...props, checkoutAvailable: true }));
  assert.match(html, /Continue to checkout/);
  assert.match(html, /href="\/book\/checkout\?bookingId=booking"/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, {
    ...props, checkoutAvailable: true, canPay: false,
  })), /Continue to checkout/);
});

test("offers a server-side payment recheck for an unresolved checkout", () => {
  const props = {
    bookingId: "booking", canPrepare: false, error: false,
    summary: { status: "available", obligation: { fee_snapshot: [], amount_kobo: 100075 } },
  };
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, props)), /Check payment status/);
  const html = renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, {
    ...props, recheckReference: "dccr_test",
  }));
  assert.match(html, /Check payment status/);
  assert.match(html, /href="\/book\/payment\/verify\?reference=dccr_test"/);
  assert.doesNotMatch(html, /Continue to checkout/);
});

test("preserves kobo at the largest supported amount", () => {
  const html = renderToStaticMarkup(React.createElement(ExactRoomPaymentSummary, {
    bookingId: "booking", canPrepare: false, error: false,
    summary: { status: "available", obligation: {
      fee_snapshot: [], amount_kobo: Number.MAX_SAFE_INTEGER,
    } },
  }));
  assert.match(html, /90,071,992,547,409\.91/);
});
