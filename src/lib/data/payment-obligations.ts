import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface ExactRoomPaymentObligation {
  id: string;
  booking_id: string;
  amount_kobo: number;
  currency: "NGN";
  fee_snapshot: Array<{ label: string; amount_kobo: number }>;
  created_at: string;
}

export async function getExactRoomPaymentObligation(bookingId: string) {
  try {
    const rows = await supabaseAuthenticatedRest<ExactRoomPaymentObligation[]>(
      `exact_room_payment_obligations?booking_id=eq.${encodeURIComponent(bookingId)}&select=id,booking_id,amount_kobo,currency,fee_snapshot,created_at&limit=1`,
    );
    return { status: "available" as const, obligation: rows[0] ?? null };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"(?:PGRST205|42P01)"/.test(error.message)) {
      console.error("Exact-room payment obligation storage is unavailable.");
      return { status: "unavailable" as const };
    }
    throw error;
  }
}

export async function prepareExactRoomPaymentObligation(bookingId: string) {
  await supabaseAuthenticatedRest<unknown>("rpc/prepare_exact_room_payment_obligation", {
    method: "POST",
    body: JSON.stringify({ p_booking_id: bookingId }),
  });
}
