import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
});
const reference = `dccr_${"a".repeat(32)}`;
let gateway, request;
mock.module(file("src/lib/payments/paystack.ts"), {
  namedExports: {
    exactRoomCheckoutConfiguration: () => ({ mode: "test", callbackUrl: "https://example.test/book/payment/verify" }),
    initializeExactRoomPayment: (...args) => gateway.initialize(...args),
    verifyExactRoomPayment: (...args) => gateway.verify(...args),
  },
});
mock.module(file("src/lib/admin/rest.ts"), { namedExports: { adminRest: async (...args) => (await import("../src/lib/supabase/secret-rest.ts")).supabaseSecretRest(...args) } });
mock.module(file("src/lib/supabase/secret-rest.ts"), {
  namedExports: { supabaseSecretRest: (...args) => request(...args) },
});
const { beginExactRoomCheckout, verifyAndAllocateExactRoom } = await import("../src/lib/payments/exact-room.ts");
const stored = {
  booking_id: "booking", reference, mode: "test",
  room_reservations: { student_user_id: "student" },
  exact_room_payment_obligations: { amount_kobo: 100075, currency: "NGN" },
};

test("initializes from the persisted server amount and saves the URL before redirect", async () => {
  const calls = [];
  request = async (path, options) => {
    calls.push(path);
    if (path === "rpc/begin_room_checkout_with_terms") {
      const input = JSON.parse(options.body);
      assert.equal(input.p_student_id, "student");
      assert.match(input.p_reference, /^dccr_[a-f0-9]{32}$/);
      return { should_initialize: true, split:{subaccount:"ACCT_Test",transaction_charge:5000,bearer:"account"},reference, amount_kobo: 100075, currency: "NGN" };
    }
    assert.match(path, /^exact_room_checkouts\?/);
    assert.equal(JSON.parse(options.body).initialization_status, "ready");
    return [{ id: "checkout" }];
  };
  gateway = { initialize: async (input, mode) => {
    assert.equal(input.amountKobo, 100075);
    assert.deepEqual(input.split,{subaccount:"ACCT_Test",transaction_charge:5000,bearer:"account"});
    assert.equal(input.reference, reference);
    assert.equal(mode, "test");
    return { authorizationUrl: "https://checkout.paystack.com/example" };
  } };
  assert.deepEqual(await beginExactRoomCheckout("booking", "obligation", "student", "a@example.test"),
    { status: "ready", authorizationUrl: "https://checkout.paystack.com/example" });
  assert.equal(calls.length, 2);
});

test("does not reinitialize an uncertain attempt", async () => {
  request = async () => ({ should_initialize: false, initialization_status: "uncertain", reference });
  gateway = { initialize: () => { throw new Error("must not initialize twice"); } };
  assert.deepEqual(await beginExactRoomCheckout("booking", "obligation", "student", "a@example.test"), { status: "pending" });
});

test("rejects another student or wrong webhook mode before contacting Paystack", async () => {
  request = async () => [stored];
  gateway = { verify: () => { throw new Error("must not verify"); } };
  await assert.rejects(verifyAndAllocateExactRoom(reference, { studentId: "other" }), /not found/);
  await assert.rejects(verifyAndAllocateExactRoom(reference, { webhookMode: "live" }), /not found/);
});

test("verified success records the outcome before exact-room allocation", async () => {
  const calls = [];
  request = async (path, options) => {
    if (path.startsWith("exact_room_checkouts?")) return [stored];
    calls.push([path, JSON.parse(options.body)]);
    if (path === "rpc/record_exact_room_checkout_verification") return "booking";
    if (path === "rpc/allocate_exact_room_for_paid_booking") return "allocation";
    throw new Error("unexpected request");
  };
  gateway = { verify: async (ref, amount, mode) => {
    assert.equal(ref, reference); assert.equal(amount, 100075); assert.equal(mode, "test");
    return { transactionId: 99, status: "success" };
  } };
  assert.deepEqual(await verifyAndAllocateExactRoom(reference, { studentId: "student" }), { bookingId: "booking", status: "allocated" });
  assert.deepEqual(calls.map(([path]) => path), ["rpc/record_exact_room_checkout_verification", "rpc/allocate_exact_room_for_paid_booking"]);
  assert.equal(calls[1][1].p_booking_id, "booking");
});

test("pending transactions never allocate and failed allocation stays reconcilable", async () => {
  const calls = [];
  request = async (path) => {
    if (path.startsWith("exact_room_checkouts?")) return [stored];
    calls.push(path);
    if (path === "rpc/record_exact_room_checkout_verification") return "booking";
    if (path === "rpc/allocate_exact_room_for_paid_booking") throw new Error("unavailable");
  };
  gateway = { verify: async () => ({ transactionId: 99, status: "pending" }) };
  assert.equal((await verifyAndAllocateExactRoom(reference, { webhookMode: "test" })).status, "pending");
  assert.deepEqual(calls, ["rpc/record_exact_room_checkout_verification"]);
  gateway.verify = async () => ({ transactionId: 99, status: "success" });
  assert.equal((await verifyAndAllocateExactRoom(reference, { webhookMode: "test" })).status, "allocation_pending");
  assert.equal(calls.at(-1), "rpc/report_allocation_exception");
});

test("verification errors mark the payment uncertain without allocating", async () => {
  const calls = [];
  request = async (path) => {
    if (path.startsWith("exact_room_checkouts?")) return [stored];
    calls.push(path);
  };
  gateway = { verify: async () => { throw new Error("amount mismatch"); } };
  await assert.rejects(verifyAndAllocateExactRoom(reference, { studentId: "student" }), /amount mismatch/);
  assert.deepEqual(calls, ["rpc/mark_exact_room_checkout_uncertain"]);
});

test("an abandoned transaction remains reserved and does not allocate", async () => {
  const calls = [];
  request = async (path) => {
    if (path.startsWith("exact_room_checkouts?")) return [stored];
    calls.push(path);
    if (path === "rpc/record_exact_room_checkout_verification") return "booking";
    throw new Error("abandoned payments must not allocate");
  };
  gateway = { verify: async () => ({ transactionId: 99, status: "abandoned" }) };
  assert.deepEqual(await verifyAndAllocateExactRoom(reference, { studentId: "student" }), {
    bookingId: "booking", status: "pending",
  });
  assert.deepEqual(calls, ["rpc/record_exact_room_checkout_verification"]);
});

test("a server-verified terminal failure releases the booking for a new availability check", async () => {
  const calls = [];
  request = async (path, options) => {
    if (path.startsWith("exact_room_checkouts?")) return [stored];
    calls.push([path, JSON.parse(options.body)]);
    if (path === "rpc/record_exact_room_checkout_verification") return "booking";
    throw new Error("failed payments must not allocate");
  };
  gateway = { verify: async () => ({ transactionId: 99, status: "failed" }) };
  assert.deepEqual(await verifyAndAllocateExactRoom(reference, { studentId: "student" }), {
    bookingId: "booking", status: "failed",
  });
  assert.deepEqual(calls, [[
    "rpc/record_exact_room_checkout_verification",
    { p_reference: reference, p_gateway_status: "failed", p_transaction_id: 99 },
  ]]);
});

test("a verified reversal opens a review and preserves the booking",async()=>{
  const calls=[];
  request=async(path,options)=>{
    if(path.startsWith("exact_room_checkouts?"))return [stored];
    calls.push([path,JSON.parse(options.body).p_event]);
    return true;
  };
  gateway={verify:()=>({status:"reversed",transactionId:123})};
  await verifyAndAllocateExactRoom(reference,{admin:true});
  assert.deepEqual(calls,[["rpc/record_payment_exception","charge.reversed"]]);
});

test("new checkout cannot omit split or make landlord pay processor charges",async()=>{
 for(const split of [undefined,{subaccount:"ACCT_Test",transaction_charge:5000,bearer:"subaccount"}]){
 request=async()=>({should_initialize:true,reference,amount_kobo:100075,currency:"NGN",split});
 gateway={initialize:()=>assert.fail("invalid checkout reached gateway")};
 await assert.rejects(beginExactRoomCheckout("booking","quote","student","a@example.test"),/invalid/);
 }
});
test("verified cancellation replay never reallocates a released room",async()=>{
 request=async path=>{assert.match(path,/^exact_room_checkouts/);return [{...stored,verified_at:"2026-12-20",room_reservations:{...stored.room_reservations,status:"cancelled"}}]};
 assert.equal((await verifyAndAllocateExactRoom(reference,{webhookMode:"test"})).status,"cancelled");
});
