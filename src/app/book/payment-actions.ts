"use server";

import { redirect } from "next/navigation";

import { getCurrentAccount } from "@/lib/data/account";
import { getExactRoomPaymentObligation, prepareExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import { getExactRoomBooking } from "@/lib/data/room-bookings";
import { beginExactRoomCheckout } from "@/lib/payments/exact-room";

function isUuid(value: FormDataEntryValue | null): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function preparePaymentSummary(formData: FormData) {
  const bookingId = formData.get("bookingId");
  if (!isUuid(bookingId)) {
    redirect("/account/bookings");
  }
  const returnPath = formData.get("returnTo") === "checkout" ? "/book/checkout" : "/book/status";
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    redirect(`/login?next=${encodeURIComponent(`${returnPath}?bookingId=${bookingId}`)}`);
  }
  let failed = false;
  try {
    await prepareExactRoomPaymentObligation(bookingId);
  } catch (error) {
    console.error("Payment summary preparation failed.", {
      code: error instanceof Error ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown" : "unknown",
    });
    failed = true;
  }
  const params = new URLSearchParams({ bookingId });
  if (failed) params.set("paymentSummary", "error");
  redirect(`${returnPath}?${params}`);
}

export async function startExactRoomPayment(formData: FormData) {
  const bookingId = formData.get("bookingId");
  const obligationId = formData.get("obligationId");
  if (!isUuid(bookingId) || !isUuid(obligationId)) redirect("/account/bookings");
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student" || !account.user.email) {
    redirect(`/login?next=${encodeURIComponent(`/book/status?bookingId=${bookingId}`)}`);
  }
  let destination: string;
  try {
    const [booking, summary] = await Promise.all([
      getExactRoomBooking(bookingId),
      getExactRoomPaymentObligation(bookingId),
    ]);
    if (!booking || summary.status !== "available" || summary.obligation?.id !== obligationId) {
      throw new Error("Booking or payment obligation not found.");
    }
    const result = await beginExactRoomCheckout(bookingId, obligationId, account.user.id, account.user.email);
    destination = result.status === "ready"
      ? result.authorizationUrl
      : `/book/status?${new URLSearchParams({ bookingId, checkout: "pending" })}`;
  } catch {
    console.error("Could not start exact-room checkout.");
    destination = `/book/status?${new URLSearchParams({ bookingId, checkout: "error" })}`;
  }
  redirect(destination);
}
