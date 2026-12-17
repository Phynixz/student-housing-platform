import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface StudentCheckout {
  booking_id: string;
  reference: string;
  initialization_status: "initializing" | "ready" | "uncertain";
  gateway_status: string | null;
  verified_at: string | null;
  created_at: string;
  exact_room_payment_obligations: {
    amount_kobo: number;
    currency: string;
    fee_snapshot: Array<{ label: string; amount_kobo: number }>;
  };
  tenant_booking_payment_attempts: { status: "pending" | "uncertain" | "succeeded" | "failed" };
}

export async function getStudentCheckouts(bookingId?: string, reference?: string) {
  const filter = `${bookingId ? `&booking_id=eq.${encodeURIComponent(bookingId)}` : ""}${reference ? `&reference=eq.${encodeURIComponent(reference)}` : ""}`;
  try {
    const checkouts = await supabaseAuthenticatedRest<StudentCheckout[]>(
      `exact_room_checkouts?select=booking_id,reference,initialization_status,gateway_status,verified_at,created_at,exact_room_payment_obligations!inner(amount_kobo,currency,fee_snapshot),tenant_booking_payment_attempts!inner(status)${filter}&order=created_at.desc`,
    );
    return { status: "available" as const, checkouts };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"(?:PGRST205|42P01)"/.test(error.message)) {
      console.error("Exact-room checkout storage is unavailable.");
      return { status: "unavailable" as const };
    }
    throw error;
  }
}

export function isVerifiedCheckout(checkout: StudentCheckout): checkout is StudentCheckout & { verified_at: string } {
  return checkout.tenant_booking_payment_attempts.status === "succeeded"
    && checkout.gateway_status === "success"
    && checkout.verified_at !== null;
}

export function canResumeExactRoomCheckout(checkout: StudentCheckout) {
  return checkout.initialization_status === "ready"
    && checkout.gateway_status === null
    && checkout.tenant_booking_payment_attempts.status === "pending";
}

export function canRecheckExactRoomPayment(checkout: StudentCheckout, bookingStatus: string) {
  const paymentStatus = checkout.tenant_booking_payment_attempts.status;
  return checkout.initialization_status !== "initializing"
    && (bookingStatus === "payment_pending" || bookingStatus === "reconciliation_required"
      ? paymentStatus === "pending" || paymentStatus === "uncertain"
      : bookingStatus === "paid_awaiting_allocation" && paymentStatus === "succeeded");
}

export function formatKobo(kobo: number) {
  return `₦${new Intl.NumberFormat("en-NG").format(Math.floor(kobo / 100))}.${String(kobo % 100).padStart(2, "0")}`;
}
