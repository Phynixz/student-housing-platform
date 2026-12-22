import { test } from "node:test";
import assert from "node:assert/strict";
import { migrationPlan, testOnly, targetMatches, eligible, paymentMatches, webhookChecks } from "../scripts/testing-readiness.mjs";

const files = ["202612210001_activity.sql", "20261025075850_first.sql", "202612210002_ledger.sql"];
const env = {
  EXACT_ROOM_PAYMENT_MODE: "test",
  EXACT_ROOM_PAYMENTS_ENABLED: "true",
  PAYSTACK_TEST_SECRET_KEY: "sk_test_placeholder",
  PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET: "whsec_placeholder",
};

test("mixed migration version lengths are ordered as filenames and only the suffix is pending", () => {
  assert.deepEqual(migrationPlan(files, [{version: "20261025075850"}]), [files[0],files[2]]);
  assert.deepEqual(migrationPlan(files, files.slice().sort().map(f => ({version:f.split("_")[0]}))), []);
});
test("migration conflicts stop the plan", () => {
  for (const version of ["202612210001", "unknown", null]) {
    assert.throws(() => migrationPlan(files, [{version}]));
  }
  assert.throws(() => migrationPlan([...files, "202612210002_duplicate.sql"], []));
  assert.throws(() => migrationPlan(["bad.sql"], []));
});
test("Supabase keys require a matching explicit hosted test reference", () => {
  const ref = "a".repeat(20);
  const config = {
    NEXT_PUBLIC_SUPABASE_URL: "https://" + ref + ".supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_placeholder",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_placeholder",
  };
  assert.equal(targetMatches(config, ref), true);
  assert.equal(targetMatches(config, "b".repeat(20)), false);
  assert.equal(targetMatches({...config,NEXT_PUBLIC_SUPABASE_URL: config.NEXT_PUBLIC_SUPABASE_URL + ".invalid"}, ref), false);
});
test("payment preflight refuses live flags, keys, fallback, and mixed modes", () => {
  assert.equal(testOnly(env),true);
  for (const override of [
    {EXACT_ROOM_PAYMENT_MODE:"live"}, {EXACT_ROOM_LIVE_PAYMENTS_ENABLED:"true"},
    {EXACT_ROOM_FINANCIAL_TERMS_APPROVED:"true"}, {PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET:"present"},
    {PAYSTACK_LIVE_SECRET_KEY:"present"}, {PAYSTACK_SECRET_KEY:"present"},
    {PAYSTACK_TEST_SECRET_KEY:"wrong-mode"}, {EXACT_ROOM_PAYMENTS_ENABLED:"false"},
  ]) assert.equal(testOnly({...env,...override}),false);
});
test("a code alone is insufficient for a verified test payout destination", () => {
  const row = {domain:"test",active:true,is_verified:true,currency:"NGN",subaccount_code:"ACCT_Example"};
  assert.equal(eligible(row), true);
  for (const override of [{domain:"live"}, {active:false}, {is_verified:false}, {currency:"USD"}, {subaccount_code:""}])
    assert.equal(eligible({...row,...override}),false);
});
test("webhook probes can never form an event or send a key", async () => {
  const site = "https://example.netlify.app";
  const result = await webhookChecks(site, env, async (url, request) => {
    assert.equal(url,site+"/api/payments/paystack/webhook");
    assert.throws(() => JSON.parse(request.body));
    assert.doesNotMatch(JSON.stringify(request),/sk_test_|whsec_/);
    const signed = request.headers["paystack-signature"] || request.headers["x-paystack-signature"];
    return Response.json({error:signed?"Invalid payload.":"Invalid webhook signature."},{status:signed?400:401});
  });
  assert.equal(result.length,3);
  assert.ok(result.every(([ok])=>ok));
});

test("receipt check rejects live data, mismatched amounts, missing fee and incorrect reference", () => {
  const row = {student_total_kobo:5500,paid_kobo:5500,processing_fee_kobo:100};
  const payment = {domain:"test",currency:"NGN",status:"success",amount:5500,fees:100,reference:"matched"};
  assert.equal(paymentMatches("matched", row, payment), true);
  for (const override of [{amount:5000},{domain:"live"},{fees:null},{fees:0},{reference:"other"},{currency:"USD"},{status:"failed"}])
    assert.equal(paymentMatches("matched", row, {...payment,...override}), false);
});
