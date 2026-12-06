import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface ExactRoomBooking {
  booking_id: string;
  property_id: string;
  property_name: string;
  room_id: string;
  room_code: string;
  room_type_name: string;
  academic_session_id: string;
  session_name: string;
  status: string;
  hold_expires_at: string;
  payment_started_at: string | null;
  allocation_confirmed?: boolean;
}

export interface StudentExactRoomBooking extends ExactRoomBooking {
  property_slug: string;
  session_starts_on: string;
  session_ends_on: string;
  allocation_id: string | null;
  payment_reference: string | null;
  payment_status: "pending" | "uncertain" | "succeeded" | "failed" | null;
  created_at: string;
}

export async function getStudentExactRoomBookings() {
  try {
    const bookings = await supabaseAuthenticatedRest<StudentExactRoomBooking[]>(
      "rpc/get_own_exact_room_bookings",
      { method: "POST", body: JSON.stringify({}) },
    );
    return { status: "available" as const, bookings };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST202"/.test(error.message)) {
      console.error("Student booking history RPC is unavailable (PGRST202).");
      return { status: "unavailable" as const };
    }
    throw error;
  }
}

export async function createExactRoomHold(
  propertyRoomId: string,
  academicSessionId: string,
  idempotencyKey: string,
) {
  return supabaseAuthenticatedRest<string>("rpc/create_exact_room_hold", {
    method: "POST",
    body: JSON.stringify({
      p_property_room_id: propertyRoomId,
      p_academic_session_id: academicSessionId,
      p_idempotency_key: idempotencyKey,
    }),
  });
}

export async function getExactRoomBooking(bookingId: string) {
  const rows = await supabaseAuthenticatedRest<ExactRoomBooking[]>(
    "rpc/get_own_exact_room_booking",
    {
      method: "POST",
      body: JSON.stringify({ p_booking_id: bookingId }),
    },
  );
  const booking = rows[0];
  if (!booking || booking.status !== "allocated") return booking ?? null;

  const [claims, allocations] = await Promise.all([
    supabaseAuthenticatedRest<Array<{ occupancy_slot_id: string | null }>>(
      `room_reservations?id=eq.${encodeURIComponent(bookingId)}&select=occupancy_slot_id&limit=1`,
    ),
    supabaseAuthenticatedRest<Array<{ occupancy_slot_id: string | null }>>(
      `room_allocations?booking_id=eq.${encodeURIComponent(bookingId)}&property_room_id=eq.${encodeURIComponent(booking.room_id)}&select=occupancy_slot_id&limit=1`,
    ),
  ]);
  return {
    ...booking,
    allocation_confirmed: Boolean(
      claims[0]?.occupancy_slot_id &&
      claims[0].occupancy_slot_id === allocations[0]?.occupancy_slot_id,
    ),
  };
}

export async function findExactRoomBooking(
  roomId: string,
  sessionId: string,
  key: string,
) {
  return supabaseAuthenticatedRest<string | null>(
    "rpc/get_own_exact_room_booking_by_key",
    {
      method: "POST",
      body: JSON.stringify({
        p_property_room_id: roomId,
        p_academic_session_id: sessionId,
        p_idempotency_key: key,
      }),
    },
  );
}
