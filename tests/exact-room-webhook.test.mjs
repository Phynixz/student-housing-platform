import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mock, test } from "node:test";

const file = (path) => pathToFileURL(resolve(path)).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier.startsWith("@/")) return nextResolve(file(`src/${specifier.slice(2)}.ts`), context);
    return nextResolve(specifier, context);
  },
});
let exactMode, legacyValid, exactHandler, legacyHandler, exactModeArgs, legacySignature;
mock.module(file("src/lib/admin/audit.ts"), {namedExports:{accountEvent:async()=>{},observe:async()=>true}});
mock.module("next/server.js", {
  namedExports: { NextResponse: { json: (body, options) => Response.json(body, options) } },
});
mock.module(file("src/lib/payments/paystack.ts"), {
  namedExports: {
    exactRoomWebhookMode: (...args) => { exactModeArgs = args; return exactMode; },
    paystackWebhookIsValid: (_body, signature) => { legacySignature = signature; return legacyValid; },
  },
});
mock.module(file("src/lib/payments/exact-room.ts"), {
  namedExports: { verifyAndAllocateExactRoom: (...args) => exactHandler(...args) },
});
mock.module(file("src/lib/payments/verification.ts"), {
  namedExports: { verifyAndRecordPaystackPayment: (...args) => legacyHandler(...args) },
});
let financialEvent, claimResult='claimed', claimed;
mock.module(file("src/lib/supabase/secret-rest.ts"),{namedExports:{supabaseSecretRest:async(path,options)=>{if(path==="rpc/claim_payment_event"){claimed=JSON.parse(options.body);return claimResult}
if(path==="rpc/finish_payment_event")return true;
financialEvent={path,...JSON.parse(options.body)};return true;}}});
const { POST } = await import("../src/app/api/payments/paystack/webhook/route.ts");
process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_example";
const reference = `dccr_${"a".repeat(32)}`;
const bodyFor = (ref) => JSON.stringify({ event: "charge.success", data: { reference: ref } });
const request = (ref = reference, headers = { "x-paystack-signature": "signature" }) =>
  new Request("https://example.test/api/payments/paystack/webhook", {
    method: "POST", headers, body: bodyFor(ref),
  });

test("rejects unsigned events without processing", async () => {
  exactMode = null; legacyValid = false;
  exactHandler = () => { throw new Error("should not run"); };
  assert.equal((await POST(request())).status, 401);
});

test("valid exact-room events invoke independent verification with the signed mode", async () => {
  exactMode = "test"; legacyValid = false;
  let calls = 0;
  exactHandler = async (ref, options) => {
    assert.equal(ref, reference); assert.equal(options.webhookMode, "test"); calls++;
    return { status: "allocated" };
  };
  assert.equal((await POST(request())).status, 200);
  assert.equal((await POST(request())).status, 200);
  assert.equal(calls, 2);
  assert.deepEqual(exactModeArgs, [bodyFor(reference), null, "signature"]);
  assert.equal(legacySignature, "signature");
});

test("passes Paystack-Signature to the mode verifier and keeps the legacy verifier separate", async () => {
  exactMode = "test"; legacyValid = false;
  const signature = "t=1760270400,v1=whk_test:signature";
  exactHandler = async () => ({ status: "allocated" });
  const response = await POST(request(reference, { "paystack-signature": signature }));
  assert.equal(response.status, 200);
  assert.deepEqual(exactModeArgs, [bodyFor(reference), signature, null]);
  assert.equal(legacySignature, null);
});

test("retries paid-but-unallocated events and preserves the legacy path", async () => {
  exactMode = "test"; legacyValid = false;
  exactHandler = async () => ({ status: "allocation_pending" });
  assert.equal((await POST(request())).status, 500);
  exactMode = null; legacyValid = true;
  let called = false;
  legacyHandler = async (ref) => { called = ref === "legacy"; };
  assert.equal((await POST(request("legacy"))).status, 200);
  assert.equal(called, true);
  assert.equal((await POST(request())).status, 401);
});

test("retries a success event while independent verification remains pending", async () => {
  exactMode = "test"; legacyValid = false;
  exactHandler = async () => ({ status: "pending" });
  assert.notEqual((await POST(request())).status, 200);
  exactHandler = async () => ({ status: "allocated" });
  assert.equal((await POST(request())).status, 200);
});

test("independently verified failed charge releases the hold without treating the webhook as authority", async () => {
  exactMode = "test"; legacyValid = false;
  let verifiedMode;
  exactHandler = async (ref, options) => {
    assert.equal(ref, reference);
    verifiedMode = options.webhookMode;
    return { status: "failed" };
  };
  assert.equal((await POST(new Request("https://example.test/api/payments/paystack/webhook", {
    method: "POST", headers: { "x-paystack-signature": "signature" },
    body: JSON.stringify({ event: "charge.failed", data: { reference } }),
  }))).status, 200);
  assert.equal(verifiedMode, "test");
});

test("rejects a signed non-object payload instead of throwing", async () => {
  exactMode = "test"; legacyValid = false;
  const invalid = new Request("https://example.test/api/payments/paystack/webhook", {
    method: "POST", headers: { "x-paystack-signature": "signature" }, body: "null",
  });
  assert.equal((await POST(invalid)).status, 400);
});

test("signed disputes create a review without allocating or refunding",async()=>{
  exactMode="test"; legacyValid=false;
  exactHandler=()=>{throw Error("no payment action expected")};
  const result=await POST(new Request("https://example.test/hook",{method:"POST",body:JSON.stringify({event:"charge.dispute.create",data:{id:42,transaction:{id:101,reference}}})}));
  assert.equal(result.status,200);
  assert.deepEqual(financialEvent,{path:"rpc/record_payment_exception",p_mode:"test",p_reference:reference,p_event:"charge.dispute.create",p_transaction:101,p_event_id:"42"});
});

test("deduplicates verified deliveries and keeps refund processing inactive",async()=>{
  exactMode="test"; legacyValid=false;
  claimResult="done";
  let called=false;exactHandler=async()=>{called=true;return {status:"allocated"}};
  assert.equal((await POST(request())).status,200);
  assert.equal(called,false);
  assert.match(claimed.p_digest,/^[a-f0-9]{64}$/);
  claimResult="claimed";financialEvent=null;
  const res=await POST(new Request("https://example.test/hook",{method:"POST",body:JSON.stringify({event:"refund.processed",data:{id:459,transaction:{reference},authorization:{secret:"never"}}})}));
  assert.equal(res.status,200);
  assert.equal(financialEvent,null);
  assert.ok(!JSON.stringify(claimed).includes("never"));
});
