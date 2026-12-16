import { NextResponse } from "next/server";

import { exactRoomWebhookMode, paystackWebhookIsValid } from "@/lib/payments/paystack";
import { verifyAndAllocateExactRoom } from "@/lib/payments/exact-room";
import { verifyAndRecordPaystackPayment } from "@/lib/payments/verification";

interface PaystackWebhookEvent {
  event?: string;
  data?: {
    reference?: string;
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
  try { exactMode = exactRoomWebhookMode(rawBody, paystackSignature, legacySignature); }
  catch (error) { console.error("Exact-room webhook key configuration is invalid.", error); }
  try { legacyValid = paystackWebhookIsValid(rawBody, legacySignature); }
  catch (error) { console.error("Legacy webhook key configuration is invalid.", error); }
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
    } catch (error) {
      console.error("Exact-room webhook processing failed.", { reference, error });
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
    return NextResponse.json(
      { error: "Payment verification could not be completed." },
      { status: 500 },
    );
  }
}
