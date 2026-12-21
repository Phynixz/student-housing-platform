import { observe } from "@/lib/admin/audit";
import { createHash, randomUUID } from "node:crypto";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { NextResponse } from "next/server";

import { exactRoomWebhookMode, paystackWebhookIsValid } from "@/lib/payments/paystack";
import { verifyAndAllocateExactRoom } from "@/lib/payments/exact-room";
import { verifyAndRecordPaystackPayment } from "@/lib/payments/verification";

interface PaystackWebhookEvent {
  event?: string;
  data?: {
    reference?: string;
    amount?: number;
    currency?: string;
    id?: number | string;
    transaction?: number | { id?: number; reference?: string };
  };
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const paystackSignature = request.headers.get("paystack-signature");
  const legacySignature = request.headers.get("x-paystack-signature");

  if (
    !process.env.PAYSTACK_SECRET_KEY?.trim() &&
    !process.env.PAYSTACK_TEST_SECRET_KEY?.trim() &&
    !process.env.PAYSTACK_LIVE_SECRET_KEY?.trim() &&
    !process.env.PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET?.trim() &&
    !process.env.PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET?.trim()
  ) {
    return NextResponse.json({ error: "Payment webhook is not configured." }, { status: 503 });
  }
  let exactMode: ReturnType<typeof exactRoomWebhookMode> = null;
  let legacyValid = false;
  try {
    exactMode = exactRoomWebhookMode(rawBody, paystackSignature, legacySignature);
  } catch (error) {
    console.error("Exact-room webhook key configuration is invalid.", error);
  }
  try {
    legacyValid = paystackWebhookIsValid(rawBody, legacySignature);
  } catch (error) {
    console.error("Legacy webhook key configuration is invalid.", error);
  }
  if (!exactMode && !legacyValid) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: PaystackWebhookEvent;

  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }
    event = parsed as PaystackWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  if (typeof event.event !== "string" || !event.event || event.event.length > 100)
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  if (
    event.data &&
    typeof event.data.reference === "string" &&
    event.data.reference.startsWith("dccr_") &&
    !exactMode
  )
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  const mode = exactMode ?? "legacy";
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  const digest = hash(rawBody);
  const nested = typeof event.data?.transaction === "object" ? event.data.transaction : null;
  const ref = nested?.reference ?? event.data?.reference;
  const identifier = event.data?.id;
  const key = hash(JSON.stringify([mode, event.event, identifier ?? digest, ref]));
  const lease = randomUUID();
  const auditRef = typeof ref === "string" && /^[a-z0-9_-]{1,120}$/i.test(ref) ? ref : digest;
  const invoke = <T>(name: string, body: object) =>
    supabaseSecretRest<T>("rpc/" + name, { method: "POST", body: JSON.stringify(body) });
  try {
    const claim = await invoke<string>("claim_payment_event", {
      p_key: key,
      p_digest: digest,
      p_mode: mode,
      p_event: event.event,
      p_external_id: identifier == null ? null : String(identifier),
      p_reference: typeof ref === "string" ? ref : null,
      p_amount: Number.isSafeInteger(event.data?.amount) ? event.data?.amount : null,
      p_currency: typeof event.data?.currency === "string" ? event.data.currency : null,
      p_lease: lease,
    });
    if (claim === "done") return NextResponse.json({ received: true });
    if (claim !== "claimed") return NextResponse.json({ error: "Delivery pending" }, { status: 503 });
    const response = await processEvent(event, exactMode, legacyValid);
    if (!(await invoke<boolean>("finish_payment_event", { p_key: key, p_lease: lease, p_ok: response.ok })))
      throw new Error();
    await observe(
      "paystack",
      response.ok ? "webhook_processed" : "webhook_retry",
      "paystack_webhook",
      auditRef,
      response.ok ? "success" : "failure",
      event.event,
    );
    return response;
  } catch {
    await observe(
      "paystack",
      "webhook_processing_failed",
      "paystack_webhook",
      auditRef,
      "failure",
      event.event,
    );
    return NextResponse.json({ error: "Webhook processing requires retry." }, { status: 503 });
  }
}

async function processEvent(
  event: PaystackWebhookEvent,
  exactMode: ReturnType<typeof exactRoomWebhookMode>,
  legacyValid: boolean,
) {
  // Refund deliveries are retained as signed evidence only.
  if (exactMode && event.event && /^(charge\.dispute\.|charge\.reversed$)/.test(event.event)) {
    const data = event.data;
    const transaction = data?.transaction;
    const nested = typeof transaction === "object" ? transaction : null;
    const id = typeof transaction === "number" ? transaction : nested?.id;
    const reference = nested?.reference ?? data?.reference;
    const exactReference =
      typeof reference === "string" && /^dccr_[a-f0-9]{32}$/.test(reference) ? reference : null;
    if (data?.id && (exactReference || Number.isSafeInteger(id))) {
      try {
        const mapped = await supabaseSecretRest<boolean>("rpc/record_payment_exception", {
          method: "POST",
          body: JSON.stringify({
            p_mode: exactMode,
            p_reference: exactReference,
            p_transaction: Number.isSafeInteger(id) ? id : null,
            p_event: event.event,
            p_event_id: String(data.id),
          }),
        });
        if (!mapped) console.warn("Payment exception did not match an exact-room checkout.");
      } catch {
        return NextResponse.json({ error: "Financial review requires retry." }, { status: 503 });
      }
    }
    return NextResponse.json({ received: true });
  }

  if (event.event !== "charge.success" && event.event !== "charge.failed") {
    return NextResponse.json({ received: true });
  }

  const reference = event.data?.reference;

  if (typeof reference !== "string" || !reference) {
    return NextResponse.json({ received: true });
  }

  if (reference.startsWith("dccr_")) {
    if (!exactMode) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    try {
      const result = await verifyAndAllocateExactRoom(reference, { webhookMode: exactMode });
      if (result.status === "pending") {
        return NextResponse.json({ error: "Payment verification requires retry." }, { status: 503 });
      }
      if (result.status === "allocation_pending") {
        return NextResponse.json({ error: "Allocation requires retry." }, { status: 500 });
      }
      return NextResponse.json({ received: true });
    } catch {
      console.error("Exact-room webhook processing failed.", { reference });
      return NextResponse.json({ error: "Payment verification could not be completed." }, { status: 500 });
    }
  }

  if (event.event === "charge.failed") {
    return NextResponse.json({ received: true });
  }

  if (!legacyValid) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });

  try {
    await verifyAndRecordPaystackPayment(reference);
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Payment verification could not be completed." }, { status: 500 });
  }
}
