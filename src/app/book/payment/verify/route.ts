import { NextResponse } from "next/server";

import { getCurrentAccount } from "@/lib/data/account";
import { verifyAndAllocateExactRoom } from "@/lib/payments/exact-room";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference");
  if (!reference || !/^dccr_[a-f0-9]{32}$/.test(reference)) {
    return NextResponse.redirect(new URL("/account/bookings", url));
  }
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    const login = new URL("/login", url);
    login.searchParams.set("next", `/book/payment/verify?reference=${encodeURIComponent(reference)}`);
    return NextResponse.redirect(login);
  }
  try {
    const result = await verifyAndAllocateExactRoom(reference, { studentId: account.user.id });
    if (result.status === "cancelled") return NextResponse.redirect(new URL("/account/bookings", url));
    const destination = new URL("/book/status", url);
    destination.searchParams.set("bookingId", result.bookingId);
    if (result.status === "failed") destination.searchParams.set("checkout", "failed");
    else if (result.status !== "allocated") destination.searchParams.set("checkout", "pending");
    return NextResponse.redirect(destination);
  } catch {
    console.error("Exact-room payment verification failed.", { reference });
    const destination = new URL("/account/bookings", url);
    destination.searchParams.set("error", "Payment verification could not be completed. Check your booking status or contact support.");
    return NextResponse.redirect(destination);
  }
}
