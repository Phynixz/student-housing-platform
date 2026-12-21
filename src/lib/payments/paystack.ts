import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const PAYSTACK_API_URL = "https://api.paystack.co";

function paystackSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();

  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured on the server.");
  }

  return key;
}

export function paymentSiteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  );
}

interface PaystackInitializeInput {
  email: string;
  amountKobo: number;
  reference: string;
  subaccountCode: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export interface PaystackInitializeResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

export interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    status: string;
    reference: string;
    amount: number;
    currency: string;
    gateway_response?: string;
    channel?: string;
    paid_at?: string | null;
    metadata?: Record<string, unknown> | null;
  };
}

async function paystackRequest<T>(
  path: string,
  options: RequestInit = {},
  secretKey = paystackSecretKey(),
): Promise<T> {
  const response = await fetch(`${PAYSTACK_API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    cache: "no-store",
  });

  const payload = (await response.json()) as T & {
    status?: boolean;
    message?: string;
  };

  if (!response.ok || payload.status === false) {
    throw new Error(
      payload.message || `Paystack request failed with status ${response.status}.`,
    );
  }

  return payload;
}

export function paystackConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
}

export async function initializePaystackTransaction(
  input: PaystackInitializeInput,
) {
  return paystackRequest<PaystackInitializeResponse>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: String(input.amountKobo),
        currency: "NGN",
        reference: input.reference,
        callback_url: input.callbackUrl,
        subaccount: input.subaccountCode,
        metadata: input.metadata,
      }),
    },
  );
}

export async function verifyPaystackTransaction(reference: string) {
  return paystackRequest<PaystackVerifyResponse>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

export function paystackWebhookIsValid(
  rawBody: string,
  providedSignature: string | null,
) {
  return webhookSignatureIsValid(rawBody, providedSignature, paystackSecretKey);
}

function webhookSignatureIsValid(
  rawBody: string,
  providedSignature: string | null,
  getSecretKey: () => string,
) {
  if (!providedSignature) {
    return false;
  }

  const expected = createHmac("sha512", getSecretKey())
    .update(rawBody)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "utf8");
  const providedBuffer = Buffer.from(providedSignature, "utf8");

  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

function configuredPaystackTestSecretKey() {
  return process.env.PAYSTACK_TEST_SECRET_KEY?.trim() || process.env.PAYSTACK_SECRET_KEY?.trim();
}

function paystackTestSecretKey() {
  const key = configuredPaystackTestSecretKey();
  if (!key || !key.startsWith("sk_test_") || key.length <= "sk_test_".length) {
    throw new Error("A valid Paystack test secret key is required in PAYSTACK_TEST_SECRET_KEY or PAYSTACK_SECRET_KEY.");
  }
  return key;
}

function validateTestPayment(reference: string, amountKobo: number) {
  if (!/^[a-zA-Z0-9._=-]{1,200}$/.test(reference)) {
    throw new Error("A valid payment reference is required.");
  }
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    throw new Error("A positive whole-kobo payment amount is required.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface CheckoutSplit {
  subaccount: string;
  transaction_charge: number;
  bearer: "account" | "subaccount";
}

interface ExactRoomTestPaymentInput {
  split?: CheckoutSplit;
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export async function initializeExactRoomTestPayment(input: ExactRoomTestPaymentInput) {
  return initializeExactRoomPayment(input, "test");
}

export async function verifyExactRoomTestPayment(reference: string, expectedAmountKobo: number) {
  const key = paystackTestSecretKey();
  validateTestPayment(reference, expectedAmountKobo);
  const response = await paystackRequest<{ status?: boolean; data?: unknown }>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
    {},
    key,
  );
  const data = response.data;
  if (
    response.status !== true ||
    !isRecord(data) ||
    data.reference !== reference ||
    data.amount !== expectedAmountKobo ||
    data.currency !== "NGN" ||
    typeof data.id !== "number" ||
    !Number.isSafeInteger(data.id) ||
    data.id <= 0 ||
    typeof data.status !== "string" ||
    !data.status.trim()
  ) {
    throw new Error("Paystack verification does not match the payment obligation.");
  }
  return { transactionId: data.id, status: data.status };
}

export function paystackTestWebhookIsValid(rawBody: string, signature: string | null) {
  return webhookSignatureIsValid(rawBody, signature, paystackTestSecretKey);
}

export type ExactRoomPaymentMode = "test" | "live";

function legacyExactRoomWebhookIsValid(
  rawBody: string,
  signature: string | null,
  mode: ExactRoomPaymentMode,
) {
  const key = mode === "test"
    ? configuredPaystackTestSecretKey()
    : process.env.PAYSTACK_LIVE_SECRET_KEY?.trim();
  const prefix = mode === "test" ? "sk_test_" : "sk_live_";
  if (!key?.startsWith(prefix) || !signature || !/^[0-9a-f]{128}$/.test(signature)) {
    return false;
  }
  const expected = createHmac("sha512", key).update(rawBody).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(expected, received);
}

function currentPaystackWebhookIsValid(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined,
) {
  if (!signatureHeader || !secret?.startsWith("whsec_")) return false;

  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const field of signatureHeader.split(",")) {
    const separator = field.indexOf("=");
    if (separator < 1) continue;
    const name = field.slice(0, separator).trim();
    const value = field.slice(separator + 1).trim();
    if (name === "t") {
      if (timestamp !== null) return false;
      timestamp = value;
    } else if (name === "v1") {
      signatures.push(value);
    }
  }

  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  const timestampSeconds = Number(timestamp);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) {
    return false;
  }

  const expected = createHmac("sha512", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest();
  return signatures.some((value) => {
    const separator = value.indexOf(":");
    if (separator < 1) return false;
    const keyId = value.slice(0, separator);
    const signature = value.slice(separator + 1);
    if (!/^whk_[A-Za-z0-9_-]+$/.test(keyId) || !/^[0-9a-f]{128}$/.test(signature)) {
      return false;
    }
    const received = Buffer.from(signature, "hex");
    return received.length === expected.length && timingSafeEqual(expected, received);
  });
}

function exactRoomSecretKey(mode: ExactRoomPaymentMode) {
  if (mode === "test") return paystackTestSecretKey();
  const key = process.env.PAYSTACK_LIVE_SECRET_KEY?.trim();
  if (!key || !key.startsWith("sk_live_") || key.length <= "sk_live_".length) {
    throw new Error("A valid Paystack live secret key is required.");
  }
  return key;
}

export function exactRoomWebhookMode(
  rawBody: string,
  paystackSignature: string | null,
  legacySignature: string | null = null,
): ExactRoomPaymentMode | null {
  if (paystackSignature) {
    for (const mode of ["test", "live"] as const) {
      const secret = mode === "test"
        ? process.env.PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET
        : process.env.PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET;
      if (currentPaystackWebhookIsValid(rawBody, paystackSignature, secret?.trim())) {
        return mode;
      }
    }
    return null;
  }

  for (const mode of ["test", "live"] as const) {
    if (legacyExactRoomWebhookIsValid(rawBody, legacySignature, mode)) return mode;
  }
  return null;
}

export function exactRoomCheckoutConfiguration(): { mode: ExactRoomPaymentMode; callbackUrl: string } {
  if (process.env.EXACT_ROOM_PAYMENTS_ENABLED !== "true") {
    throw new Error("Exact-room checkout is not enabled.");
  }
  const mode = process.env.EXACT_ROOM_PAYMENT_MODE;
  if (mode !== "test" && mode !== "live") throw new Error("Exact-room payment mode is not configured.");
  if (mode === "live" && (process.env.EXACT_ROOM_LIVE_PAYMENTS_ENABLED !== "true" || process.env.EXACT_ROOM_FINANCIAL_TERMS_APPROVED !== "true")) {
    throw new Error("Live checkout and its financial terms must be explicitly approved.");
  }
  exactRoomSecretKey(mode);
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL is required for checkout.");
  const url = new URL(site);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
      (url.protocol !== "https:" && !(mode === "test" && url.protocol === "http:" && url.hostname === "localhost"))) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid HTTPS origin.");
  }
  return { mode, callbackUrl: new URL("/book/payment/verify", url).href };
}

export function exactRoomCheckoutAvailable() {
  try {
    exactRoomCheckoutConfiguration();
    return true;
  } catch {
    if (process.env.EXACT_ROOM_PAYMENTS_ENABLED === "true") {
      console.error("Exact-room checkout configuration is invalid. Check the payment mode, secret key and site URL.");
    }
    return false;
  }
}

export async function initializeExactRoomPayment(input: ExactRoomTestPaymentInput, mode: ExactRoomPaymentMode) {
  validateTestPayment(input.reference, input.amountKobo);
  const split = input.split;
  if (split && (!/^ACCT_[A-Za-z0-9]+$/.test(split.subaccount) ||
    !Number.isSafeInteger(split.transaction_charge) || split.transaction_charge < 0 ||
    split.transaction_charge >= input.amountKobo || !["account","subaccount"].includes(split.bearer))) {
    throw new Error("Invalid checkout split.");
  }
  const response = await paystackRequest<{ status?: boolean; data?: unknown }>(
    "/transaction/initialize",
    {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        email: input.email,
        amount: String(input.amountKobo),
        currency: "NGN",
        reference: input.reference,
        callback_url: input.callbackUrl,
        ...(split ? { subaccount: split.subaccount, transaction_charge: split.transaction_charge, bearer: split.bearer } : {}),
        metadata: input.metadata,
      }),
    },
    exactRoomSecretKey(mode),
  );
  const data = response.data;
  if (response.status !== true || !isRecord(data) || data.reference !== input.reference || typeof data.authorization_url !== "string") {
    throw new Error("Paystack returned an invalid checkout response.");
  }
  let url: URL;
  try {
    url = new URL(data.authorization_url);
  } catch {
    throw new Error("Paystack returned an invalid checkout URL.");
  }
  if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com" || url.port || url.username || url.password) {
    throw new Error("Paystack returned an invalid checkout URL.");
  }
  return { authorizationUrl: url.href };
}

export async function verifyExactRoomPayment(reference: string, expectedAmountKobo: number, mode: ExactRoomPaymentMode) {
  validateTestPayment(reference, expectedAmountKobo);
  const response = await paystackRequest<{ status?: boolean; data?: unknown }>(
    `/transaction/verify/${encodeURIComponent(reference)}`, { signal: AbortSignal.timeout(15000) }, exactRoomSecretKey(mode),
  );
  const data = response.data;
  if (response.status !== true || !isRecord(data) || data.reference !== reference ||
      data.amount !== expectedAmountKobo || data.currency !== "NGN" || data.domain !== mode ||
      typeof data.id !== "number" || !Number.isSafeInteger(data.id) || data.id <= 0 ||
      typeof data.status !== "string" || !data.status.trim()) {
    throw new Error("Paystack verification does not match the payment obligation.");
  }
  return {
    transactionId: data.id,
    status: data.status,
    ...(typeof data.paid_at==="string" && Number.isFinite(Date.parse(data.paid_at)) ? {paidAt:data.paid_at}:{}),
    ...(typeof data.fees === "number" && Number.isSafeInteger(data.fees) && data.fees >= 0 ? { fee: data.fees } : {}),
    ...(typeof data.channel === "string" ? { channel: data.channel } : {}),
  };
}
