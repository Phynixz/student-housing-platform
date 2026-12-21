import { adminRest } from "@/lib/admin/rest";
import "server-only";

import { randomUUID } from "node:crypto";

import {
  exactRoomCheckoutConfiguration,
  initializeExactRoomPayment,
  verifyExactRoomPayment,
  type CheckoutSplit,
  type ExactRoomPaymentMode,
} from "@/lib/payments/paystack";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

interface CheckoutStart {
  split?: CheckoutSplit;
  should_initialize: boolean;
  reference: string;
  initialization_status?: "initializing" | "ready" | "uncertain";
  authorization_url?: string | null;
  amount_kobo?: number;
  currency?: string;
}

interface StoredCheckout {
  booking_id: string;
  reference: string;
  mode: ExactRoomPaymentMode;
  exact_room_payment_obligations: { amount_kobo: number; currency: string };
  verified_at: string | null;
  room_reservations: { student_user_id: string; status: string };
}

function rpc<T>(name: string, args: Record<string, unknown>) {
  return supabaseSecretRest<T>(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
}

export async function beginExactRoomCheckout(
  bookingId: string,
  obligationId: string,
  studentId: string,
  email: string,
) {
  const { mode, callbackUrl } = exactRoomCheckoutConfiguration();
  const checkout = await rpc<CheckoutStart>("begin_room_checkout_with_terms", {
    p_booking_id: bookingId,
    p_student_id: studentId,
    p_obligation_id: obligationId,
    p_reference: `dccr_${randomUUID().replaceAll("-", "")}`,
    p_mode: mode,
  });
  if (!checkout.should_initialize) {
    return checkout.initialization_status === "ready" && checkout.authorization_url
      ? { status: "ready" as const, authorizationUrl: checkout.authorization_url }
      : { status: "pending" as const };
  }
  if (
    !checkout.split ||
    checkout.split.bearer !== "account" ||
    checkout.split.transaction_charge <= 0 ||
    !Number.isSafeInteger(checkout.amount_kobo) ||
    !checkout.amount_kobo ||
    checkout.amount_kobo <= 0 ||
    checkout.currency !== "NGN"
  ) {
    throw new Error("The stored payment obligation is invalid.");
  }
  try {
    const initialized = await initializeExactRoomPayment(
      {
        email,
        amountKobo: checkout.amount_kobo,
        reference: checkout.reference,
        callbackUrl,
        metadata: {},
        split: checkout.split,
      },
      mode,
    );
    const saved = await supabaseSecretRest<Array<{ id: string }>>(
      `exact_room_checkouts?reference=eq.${encodeURIComponent(checkout.reference)}&initialization_status=eq.initializing&select=id`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          initialization_status: "ready",
          split_instructed: Boolean(checkout.split),
          authorization_url: initialized.authorizationUrl,
          updated_at: new Date().toISOString(),
        }),
      },
    );
    if (saved.length !== 1) throw new Error("The checkout URL could not be persisted.");
    return { status: "ready" as const, authorizationUrl: initialized.authorizationUrl };
  } catch (error) {
    console.error("Exact-room checkout initialization is uncertain.", { reference: checkout.reference });
    try {
      await supabaseSecretRest(
        `exact_room_checkouts?reference=eq.${encodeURIComponent(checkout.reference)}&initialization_status=eq.initializing`,
        {
          method: "PATCH",
          prefer: "return=minimal",
          body: JSON.stringify({ initialization_status: "uncertain", updated_at: new Date().toISOString() }),
        },
      );
    } catch {
      console.error("Could not record uncertain checkout initialization.", { reference: checkout.reference });
    }
    throw error;
  }
}

export async function verifyAndAllocateExactRoom(
  reference: string,
  options:
    | { studentId: string; webhookMode?: never; admin?: never }
    | { webhookMode: ExactRoomPaymentMode; studentId?: never; admin?: never }
    | { admin: true; reason?: string; studentId?: never; webhookMode?: never },
) {
  if (!/^dccr_[a-f0-9]{32}$/.test(reference)) throw new Error("Invalid exact-room payment reference.");
  const rpc = <T>(name: string, args: object) =>
    (options.admin ? adminRest : supabaseSecretRest)<T>("rpc/" + name, {
      method: "POST",
      ...(options.admin ? { reason: options.reason, auditId: reference } : {}),
      body: JSON.stringify(args),
    });
  const rows = await supabaseSecretRest<StoredCheckout[]>(
    `exact_room_checkouts?reference=eq.${encodeURIComponent(reference)}&select=booking_id,reference,mode,verified_at,exact_room_payment_obligations!inner(amount_kobo,currency),room_reservations!inner(student_user_id,status)&limit=1`,
  );
  const checkout = rows[0];
  if (
    !checkout ||
    (options.studentId && checkout.room_reservations.student_user_id !== options.studentId) ||
    (options.webhookMode && checkout.mode !== options.webhookMode)
  ) {
    throw new Error("Payment reference not found.");
  }
  if (checkout.verified_at && checkout.room_reservations.status === "cancelled")
    return { bookingId: checkout.booking_id, status: "cancelled" as const };
  const obligation = checkout.exact_room_payment_obligations;
  if (
    obligation.currency !== "NGN" ||
    !Number.isSafeInteger(obligation.amount_kobo) ||
    obligation.amount_kobo <= 0
  ) {
    throw new Error("Stored payment obligation is invalid.");
  }
  let verification: Awaited<ReturnType<typeof verifyExactRoomPayment>>;
  try {
    verification = await verifyExactRoomPayment(reference, obligation.amount_kobo, checkout.mode);
  } catch (error) {
    try {
      await rpc("mark_exact_room_checkout_uncertain", { p_reference: reference });
    } catch {
      console.error("Could not record inconclusive payment verification.", { reference });
    }
    throw error;
  }
  if (verification.status === "reversed") {
    await rpc("record_payment_exception", {
      p_reference: reference,
      p_mode: checkout.mode,
      p_event: "charge.reversed",
      p_event_id: String(verification.transactionId),
      p_transaction: verification.transactionId,
    });
    return { bookingId: checkout.booking_id, status: "pending" as const };
  }
  const hasEvidence =
    verification.paidAt !== undefined || verification.fee !== undefined || verification.channel !== undefined;
  const bookingId = await rpc<string>(
    verification.paidAt
      ? "record_paid_checkout"
      : hasEvidence
        ? "record_checkout_evidence"
        : "record_exact_room_checkout_verification",
    {
      ...(verification.paidAt ? { p_paid_at: verification.paidAt } : {}),
      ...(hasEvidence ? { p_fee: verification.fee ?? null, p_method: verification.channel ?? null } : {}),
      p_reference: reference,
      p_gateway_status: verification.status,
      p_transaction_id: verification.transactionId,
    },
  );
  if (bookingId !== checkout.booking_id)
    throw new Error("Payment verification returned an unexpected booking.");
  if (verification.status === "failed") return { bookingId, status: "failed" as const };
  if (verification.status !== "success") return { bookingId, status: "pending" as const };
  try {
    await rpc<string>("allocate_exact_room_for_paid_booking", { p_booking_id: bookingId });
    return { bookingId, status: "allocated" as const };
  } catch {
    console.error("Verified exact-room payment awaits allocation.", { reference });
    try {
      await rpc("report_allocation_exception", { p_booking: bookingId });
    } catch {
      console.error("Could not notify the agency about pending allocation.", { reference });
    }
    return { bookingId, status: "allocation_pending" as const };
  }
}
