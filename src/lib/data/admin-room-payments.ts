import "server-only";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export interface AdminRoomPayment {
  reference: string;
  mode: string;
  student_name: string | null;
  student_id: string;
  property_name: string;
  room_code: string;
  session_name: string;
  amount_kobo: number;
  payment_status: string;
  gateway_status: string | null;
  verified_at: string | null;
  booking_status: string;
  allocation_confirmed: boolean;
  initialization_status: string;
  created_at: string;
}

export function getAdminRoomPaymentGroup(payment: AdminRoomPayment) {
  if (payment.booking_status === "cancelled") return "cancelled";
  if (
    !payment.allocation_confirmed &&
    (payment.verified_at ||
      payment.payment_status === "succeeded" ||
      ["paid_awaiting_allocation", "reconciliation_required"].includes(payment.booking_status))
  )
    return "exception";
  if (payment.payment_status === "failed") return "failed";
  return payment.allocation_confirmed ? "confirmed" : "awaiting";
}

export async function getAdminRoomPayments(propertyId?: string) {
  await requireAdmin("/admin/payments");
  try {
    const payments = await supabaseSecretRest<AdminRoomPayment[]>(
      propertyId ? "rpc/get_property_checkout_admin_queue" : "rpc/get_exact_room_checkout_admin_queue",
      {
        method: "POST",
        body: JSON.stringify({ p_property_id: propertyId }),
      },
    );
    return { status: "available" as const, payments };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST202"/.test(error.message)) {
      console.error("Exact-room payment admin queue is unavailable.");
      return { status: "unavailable" as const };
    }
    throw error;
  }
}
