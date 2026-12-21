import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const {
  initializeExactRoomTestPayment,
  verifyExactRoomTestPayment,
  paystackTestWebhookIsValid,
  initializeExactRoomPayment,
  verifyExactRoomPayment,
  exactRoomCheckoutConfiguration,
  exactRoomCheckoutAvailable,
  exactRoomWebhookMode,
} = await import("../src/lib/payments/paystack.ts");

const key = "sk_test_example";
const input = {
  email: "student@example.test",
  amountKobo: 100250,
  reference: "room-test-123",
  callbackUrl: "https://example.test/payments/verify",
  metadata: { bookingId: "booking" },
};

async function withFetch(response, run) {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.PAYSTACK_TEST_SECRET_KEY;
  process.env.PAYSTACK_TEST_SECRET_KEY = key;
  const calls = [];
  globalThis.fetch = async (...args) => {
    calls.push(args);
    return Response.json(response);
  };
  try {
    await run(calls);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.PAYSTACK_TEST_SECRET_KEY;
    else process.env.PAYSTACK_TEST_SECRET_KEY = previousKey;
  }
}

test("initializes a full test payment without a settlement split", async () => {
  await withFetch({
    status: true,
    data: { authorization_url: "https://checkout.paystack.com/test123", reference: input.reference },
  }, async (calls) => {
    const result = await initializeExactRoomTestPayment(input);
    assert.equal(result.authorizationUrl, "https://checkout.paystack.com/test123");
    const [url, options] = calls[0];
    assert.equal(url, "https://api.paystack.co/transaction/initialize");
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    assert.deepEqual(JSON.parse(options.body), {
      email: input.email, amount: String(input.amountKobo), currency: "NGN",
      reference: input.reference, callback_url: input.callbackUrl, metadata: input.metadata,
    });
  });
});

test("rejects live keys and invalid amounts without contacting Paystack", async () => {
  await withFetch({}, async (calls) => {
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_live_example";
    await assert.rejects(initializeExactRoomTestPayment(input), /test.*key/i);
    process.env.PAYSTACK_TEST_SECRET_KEY = key;
    for (const amountKobo of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      await assert.rejects(initializeExactRoomTestPayment({ ...input, amountKobo }), /amount/i);
    }
    assert.equal(calls.length, 0);
  });
});

test("uses a legacy-named test key for checkout and legacy webhooks without accepting live keys", async () => {
  const previousLegacy = process.env.PAYSTACK_SECRET_KEY;
  try {
    await withFetch({
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/test123", reference: input.reference },
    }, async (calls) => {
      delete process.env.PAYSTACK_TEST_SECRET_KEY;
      process.env.PAYSTACK_SECRET_KEY = key;
      await initializeExactRoomTestPayment(input);
      assert.equal(calls[0][1].headers.Authorization, `Bearer ${key}`);
      const body = '{"event":"charge.success"}';
      const signature = createHmac("sha512", key).update(body).digest("hex");
      assert.equal(exactRoomWebhookMode(body, null, signature), "test");

      process.env.PAYSTACK_SECRET_KEY = "sk_live_example";
      await assert.rejects(initializeExactRoomTestPayment(input), /test.*key/i);
      assert.equal(exactRoomWebhookMode(body, null, signature), null);
      process.env.PAYSTACK_SECRET_KEY = key;
      process.env.PAYSTACK_TEST_SECRET_KEY = "sk_live_invalid";
      await assert.rejects(initializeExactRoomTestPayment(input), /test.*key/i);
    });
  } finally {
    if (previousLegacy === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = previousLegacy;
  }
});

test("rejects an unexpected checkout reference or redirect destination", async () => {
  for (const data of [
    { authorization_url: "https://checkout.paystack.com/ok", reference: "another" },
    { authorization_url: "https://example.test/checkout", reference: input.reference },
    { authorization_url: "javascript:alert(1)", reference: input.reference },
  ]) {
    await withFetch({ status: true, data }, async () => {
      await assert.rejects(initializeExactRoomTestPayment(input), /checkout/i);
    });
  }
  await withFetch({
    data: { authorization_url: "https://checkout.paystack.com/ok", reference: input.reference },
  }, async () => {
    await assert.rejects(initializeExactRoomTestPayment(input), /checkout/i);
  });
});

test("verifies the gateway reference, whole amount and currency against a trusted obligation", async () => {
  const data = { id: 123, status: "success", reference: input.reference, amount: input.amountKobo, currency: "NGN" };
  await withFetch({ status: true, data }, async (calls) => {
    const result = await verifyExactRoomTestPayment(input.reference, input.amountKobo);
    assert.equal(result.status, "success");
    assert.equal(result.transactionId, 123);
    assert.match(calls[0][0], /transaction\/verify\/room-test-123$/);
  });
  for (const mismatch of [{ reference: "other" }, { amount: 1 }, { currency: "USD" }, { id: 0 }]) {
    await withFetch({ status: true, data: { ...data, ...mismatch } }, async () => {
      await assert.rejects(verifyExactRoomTestPayment(input.reference, input.amountKobo), /verification/i);
    });
  }
  await withFetch({ data }, async () => {
    await assert.rejects(verifyExactRoomTestPayment(input.reference, input.amountKobo), /verification/i);
  });
});

test("authenticates webhook bytes with the test key and rejects tampering", async () => {
  await withFetch({}, async () => {
    const body = '{"event":"charge.success"}';
    const signature = createHmac("sha512", key).update(body).digest("hex");
    assert.equal(paystackTestWebhookIsValid(body, signature), true);
    assert.equal(paystackTestWebhookIsValid(`${body} `, signature), false);
    assert.equal(paystackTestWebhookIsValid(body, "bad"), false);
    assert.equal(paystackTestWebhookIsValid(body, null), false);
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_live_example";
    assert.throws(() => paystackTestWebhookIsValid(body, signature), /test.*key/i);
  });
});

test("real checkout validates response and verification includes the Paystack environment", async () => {
    await withFetch({ status: true, data: { authorization_url: "https://checkout.paystack.com/test123", reference: input.reference } }, async (calls) => {
      assert.equal((await initializeExactRoomPayment(input, "test")).authorizationUrl, "https://checkout.paystack.com/test123");
      assert.equal(JSON.parse(calls[0][1].body).amount, "100250");
    });
    const data = { id: 123, status: "success", reference: input.reference, amount: input.amountKobo, currency: "NGN", domain: "test" };
    await withFetch({ status: true, data }, async () => {
      assert.equal((await verifyExactRoomPayment(input.reference, input.amountKobo, "test")).status, "success");
    });
    for (const mismatch of [{ domain: "live" }, { reference: "other" }, { amount: 1 }, { currency: "USD" }, { id: 0 }]) {
      await withFetch({ status: true, data: { ...data, ...mismatch } }, async () => {
        await assert.rejects(verifyExactRoomPayment(input.reference, input.amountKobo, "test"), /verification/i);
      });
    }
  });

test("live checkout requires explicit enablement and financial approval", () => {
    const names = ["EXACT_ROOM_PAYMENTS_ENABLED", "EXACT_ROOM_PAYMENT_MODE", "EXACT_ROOM_LIVE_PAYMENTS_ENABLED", "EXACT_ROOM_FINANCIAL_TERMS_APPROVED", "PAYSTACK_LIVE_SECRET_KEY", "NEXT_PUBLIC_SITE_URL"];
    const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
    try {
      process.env.EXACT_ROOM_PAYMENTS_ENABLED = "true";
      process.env.EXACT_ROOM_PAYMENT_MODE = "live";
      process.env.PAYSTACK_LIVE_SECRET_KEY = "sk_live_example";
      process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";
      delete process.env.EXACT_ROOM_LIVE_PAYMENTS_ENABLED;
      delete process.env.EXACT_ROOM_FINANCIAL_TERMS_APPROVED;
      assert.throws(exactRoomCheckoutConfiguration, /explicitly approved/);
      process.env.EXACT_ROOM_LIVE_PAYMENTS_ENABLED = "true";
      assert.throws(exactRoomCheckoutConfiguration, /explicitly approved/);
      process.env.EXACT_ROOM_FINANCIAL_TERMS_APPROVED = "true";
      assert.equal(exactRoomCheckoutConfiguration().mode, "live");
    } finally {
      for (const name of names) {
        if (previous[name] === undefined) delete process.env[name];
        else process.env[name] = previous[name];
      }
    }
  });

test("checkout availability requires a valid key and callback origin as well as enablement", () => {
  const names = ["EXACT_ROOM_PAYMENTS_ENABLED", "EXACT_ROOM_PAYMENT_MODE", "PAYSTACK_TEST_SECRET_KEY", "PAYSTACK_SECRET_KEY", "NEXT_PUBLIC_SITE_URL"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.EXACT_ROOM_PAYMENTS_ENABLED = "true";
    process.env.EXACT_ROOM_PAYMENT_MODE = "test";
    delete process.env.PAYSTACK_TEST_SECRET_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";
    assert.equal(exactRoomCheckoutAvailable(), false);
    process.env.PAYSTACK_TEST_SECRET_KEY = "sk_test_example";
    process.env.NEXT_PUBLIC_SITE_URL = "http://example.test";
    assert.equal(exactRoomCheckoutAvailable(), false);
    process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";
    assert.equal(exactRoomCheckoutAvailable(), true);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("identifies the signed webhook environment without trusting the payload", async () => {
    await withFetch({}, async () => {
      const body = '{"event":"charge.success"}';
      const signature = createHmac("sha512", key).update(body).digest("hex");
      assert.equal(exactRoomWebhookMode(body, null, signature), "test");
      assert.equal(exactRoomWebhookMode(`${body} `, null, signature), null);
  });
});

test("verifies timestamped Paystack-Signature headers with the mode-specific signing secret", (t) => {
  // Keep the +/-301s boundary stable even if the test crosses a second.
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const names = [
    "PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET",
    "PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET",
    "PAYSTACK_TEST_SECRET_KEY",
    "PAYSTACK_LIVE_SECRET_KEY",
  ];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  const body = '{"event":"charge.success","data":{"reference":"test"}}';
  const timestamp = Math.floor(Date.now() / 1000);
  const testSecret = "whsec_test_example";
  const liveSecret = "whsec_live_example";
  const signatureFor = (secret, time) =>
    createHmac("sha512", secret).update(`${time}.${body}`).digest("hex");

  try {
    process.env.PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET = testSecret;
    process.env.PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET = liveSecret;
    delete process.env.PAYSTACK_TEST_SECRET_KEY;
    delete process.env.PAYSTACK_LIVE_SECRET_KEY;

    const testHeader = `t=${timestamp},v1=whk_test:${signatureFor(testSecret, timestamp)}`;
    const liveHeader = `t=${timestamp},v1=whk_live:${signatureFor(liveSecret, timestamp)}`;
    assert.equal(exactRoomWebhookMode(body, testHeader), "test");
    assert.equal(exactRoomWebhookMode(body, liveHeader), "live");
    assert.equal(exactRoomWebhookMode(body, testHeader, "0".repeat(128)), "test");
    assert.equal(
      exactRoomWebhookMode(body, `t=${timestamp},v1=whk_old:${"0".repeat(128)},v1=whk_test:${signatureFor(testSecret, timestamp)}`),
      "test",
    );
    assert.equal(
      exactRoomWebhookMode(body, `t=${timestamp - 301},v1=whk_test:${signatureFor(testSecret, timestamp - 301)}`),
      null,
    );
    assert.equal(
      exactRoomWebhookMode(body, `t=${timestamp + 301},v1=whk_test:${signatureFor(testSecret, timestamp + 301)}`),
      null,
    );
    assert.equal(
      exactRoomWebhookMode(body, `t=${timestamp},t=${timestamp},v1=whk_test:${signatureFor(testSecret, timestamp)}`),
      null,
    );
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("sends approved split in kobo and rejects invalid overrides", async () => {
  await withFetch({status:true,data:{authorization_url:"https://checkout.paystack.com/test123",reference:input.reference}}, async calls=>{
    const split={subaccount:"ACCT_Example",transaction_charge:12000,bearer:"subaccount"};
    await initializeExactRoomTestPayment({...input,split});
    const data=JSON.parse(calls[0][1].body);
    for(const [key,value] of Object.entries(split)) assert.equal(data[key],value);
    await assert.rejects(initializeExactRoomTestPayment({...input,split:{...split,transaction_charge:input.amountKobo}}),/Invalid checkout split/);
    assert.equal(calls.length,1);
  });
});
