import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const reactUrl = import.meta.resolve("react");
const mocks = {
  "next/link": `import {createElement} from "${reactUrl}"; export default function Link({href,children,...props}) { return createElement("a",{href,...props},children); }`,
  "@/components/booking/CheckoutPanel": `import {createElement as h} from "${reactUrl}"; export default function Panel({booking,canPay,testMode}) { return h("p",null,booking.room_code,"/",String(canPay),"/",String(testMode)); }`,
  "@/components/layout/StudentSiteHeader": "export default function Header() { return null; }",
  "@/components/layout/StudentSiteFooter": "export default function Footer() { return null; }",
  "@/lib/data/account": "export async function getCurrentAccount() { return globalThis.checkoutRoute.account; }",
  "@/lib/data/room-bookings": "export async function getExactRoomBooking(id) { globalThis.checkoutRoute.lookups.push(id); return globalThis.checkoutRoute.booking; }",
  "@/lib/data/payment-obligations": "export async function getExactRoomPaymentObligation() { return {status:'available',obligation:null}; }",
  "@/lib/data/exact-room-checkouts": "export async function getStudentCheckouts() {return {status:'available',checkouts:globalThis.checkoutRoute.checkouts ?? []};} export function canResumeExactRoomCheckout(checkout) {return checkout.resumable === true;}",
  "@/lib/payments/paystack": "export function exactRoomCheckoutAvailable() {return true;} export function exactRoomCheckoutConfiguration() {return {mode:'test'};}",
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
const { default: CheckoutPage } = await import("../src/app/book/checkout/page.tsx");
const bookingId = "90000000-0000-4000-8000-000000000001";
async function render(params) {
  const page = CheckoutPage({ searchParams: Promise.resolve(params) });
  const content = page.props.children[1].props.children.props.children;
  return renderToStaticMarkup(await content.type(content.props));
}
function setup(account, booking = null) { globalThis.checkoutRoute = { account, booking, lookups: [] }; }

test("checkout checks the account before looking up a booking", async () => {
  setup({ user: null, profile: null });
  assert.match(await render({ bookingId }), /Sign in to continue/);
  assert.deepEqual(globalThis.checkoutRoute.lookups, []);
  setup({ user: { id: "landlord" }, profile: { role: "provider" } });
  assert.match(await render({ bookingId }), /Sign in to continue/);
  assert.deepEqual(globalThis.checkoutRoute.lookups, []);
});

test("checkout handles invalid or unavailable bookings without showing another student's room", async () => {
  setup({ user: { id: "student" }, profile: { role: "student" } });
  assert.match(await render({ bookingId: "invalid" }), /Choose a booking/);
  assert.deepEqual(globalThis.checkoutRoute.lookups, []);
  assert.match(await render({ bookingId }), /Booking unavailable/);
  assert.deepEqual(globalThis.checkoutRoute.lookups, [bookingId]);
});

test("checkout only enables payment for an eligible booking", async () => {
  const account = { user: { id: "student", email: "student@example.test" }, profile: { role: "student" } };
  setup(account, { booking_id: bookingId, room_code: "A01", status: "held", payment_started_at: null });
  assert.match(await render({ bookingId }), /A01\/true\/true/);
  globalThis.checkoutRoute.booking.status = "allocated";
  assert.match(await render({ bookingId }), /A01\/false\/true/);
  globalThis.checkoutRoute.booking.status = "expired";
  assert.match(await render({ bookingId }), /A01\/false\/true/);
  globalThis.checkoutRoute.booking.status = "payment_pending";
  globalThis.checkoutRoute.checkouts = [{ resumable: true }];
  assert.match(await render({ bookingId }), /A01\/true\/true/);
  globalThis.checkoutRoute.checkouts = [{ resumable: false }];
  assert.match(await render({ bookingId }), /A01\/false\/true/);
});
