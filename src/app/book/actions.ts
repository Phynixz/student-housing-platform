"use server";

import { redirect } from "next/navigation";

import { getCurrentAccount } from "@/lib/data/account";
import { prepareExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import {
  createExactRoomHold,
  findExactRoomBooking,
} from "@/lib/data/room-bookings";

export type HoldActionState = { error: string };

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function failureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("No verified occupancy unit remains")) {
    return "This exact room is no longer available for your session. Choose another room.";
  }
  if (message.includes("No open academic session is currently available")) {
    return "Booking is unavailable because the agency has not opened a valid academic session for this property's institution.";
  }
  if (message.includes("already have an active room claim")) {
    return "You already have an active room claim for this session. Wait for an uninitiated hold to expire before making another.";
  }
  if (message.includes("idempotency key")) {
    return "This request conflicts with an earlier room selection. Return to room selection and try again.";
  }
  if (message.includes("PGRST202") || message.includes("PGRST205")) {
    return "Room reservations are not yet available in this environment.";
  }
  return "We could not confirm the hold. Retry this request; your selected room will not be changed.";
}

export async function confirmRoomHold(
  _previousState: HoldActionState,
  formData: FormData,
): Promise<HoldActionState> {
  const roomId = field(formData, "physicalRoomId");
  const key = field(formData, "idempotencyKey");
  if (!isUuid(roomId) || !isUuid(key)) {
    return { error: "Select a valid room and try again." };
  }

  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    return { error: "Sign in with a student account to reserve a room." };
  }

  let bookingId: string;
  try {
    bookingId = await createExactRoomHold(roomId, key);
  } catch (error) {
    console.error("Exact-room hold failed.", {
      code: error instanceof Error
        ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown"
        : "unknown",
    });
    return { error: failureMessage(error) };
  }
  if (!isUuid(bookingId)) return { error: "The room hold could not be confirmed. Check your bookings before trying again." };
  const params = new URLSearchParams({ bookingId });
  try {
    await prepareExactRoomPaymentObligation(bookingId);
  } catch (error) {
    console.error("Payment summary preparation after hold failed.", {
      code: error instanceof Error ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown" : "unknown",
    });
    params.set("paymentSummary", "error");
  }
  redirect(`/book/checkout?${params}`);
}

export async function recoverRoomHold(
  _previousState: HoldActionState,
  formData: FormData,
): Promise<HoldActionState> {
  const roomId = field(formData, "physicalRoomId");
  const key = field(formData, "idempotencyKey");
  if (!isUuid(roomId) || !isUuid(key)) {
    return { error: "No previous hold request was found in this browser tab." };
  }
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    return { error: "Sign in with the student account used for the request." };
  }
  let bookingId: string | null;
  try {
    bookingId = await findExactRoomBooking(roomId, key);
  } catch (error) {
    console.error("Exact-room hold recovery failed.", {
      code: error instanceof Error
        ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown"
        : "unknown",
    });
    return { error: "We could not check your previous request. Try again." };
  }
  if (!bookingId) return { error: "No booking was created for this request." };
  redirect(`/book/status?bookingId=${encodeURIComponent(bookingId)}`);
}
