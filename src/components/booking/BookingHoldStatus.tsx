"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { holdRequestStorageKey } from "@/lib/booking/hold-request-key";
import type { ExactRoomBooking } from "@/lib/data/room-bookings";

export default function BookingHoldStatus({ booking, checkoutAvailable = false }: { booking: ExactRoomBooking; checkoutAvailable?: boolean }) {
  const router = useRouter();
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (booking.status !== "held" || booking.payment_started_at) return;
    const expiresAt = Date.parse(booking.hold_expires_at);
    const interval = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSeconds(seconds);
      if (seconds === 0) {
        window.clearInterval(interval);
        router.refresh();
      }
    }, 1000);
    return () => {
      window.clearInterval(interval);
    };
  }, [booking.hold_expires_at, booking.payment_started_at, booking.status, router]);

  const isExpired = booking.status === "expired";
  const isPaymentFailed = booking.status === "payment_failed";
  const isHeld = booking.status === "held" && !isExpired;
  const expiry = new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
    timeZoneName: undefined,
  }).format(new Date(booking.hold_expires_at));
  const retryQuery = new URLSearchParams({
    step: "roomType",
    propertyId: booking.property_id,
    sessionId: booking.academic_session_id,
    physicalRoomId: booking.room_id,
  });
  const heading = booking.status === "cancelled" ? "Booking cancelled" : isExpired
    ? "Your uninitiated hold has expired"
    : isPaymentFailed
      ? "Your payment did not go through"
    : isHeld
      ? "Your room is temporarily held"
      : booking.status === "allocated" && booking.allocation_confirmed
        ? "Your room is confirmed"
        : booking.status === "paid_awaiting_allocation"
          ? "Allocation is being confirmed"
          : "Your booking status";

  const activeTimer = isHeld && !booking.payment_started_at;
  const needsSupport = booking.status === "allocated" && !booking.allocation_confirmed;
  const confirmed = booking.status === "allocated" && booking.allocation_confirmed;
  const processing = ["payment_pending", "reconciliation_required", "paid_awaiting_allocation"].includes(booking.status);
  const message = booking.status === "cancelled" ? "This room has been released. View your bookings for the cancellation decision and any refund status." : isExpired || isPaymentFailed ? "This booking no longer reserves capacity. Check the same room again; it will not be substituted. If it is available, you can start a new booking."
    : isHeld ? checkoutAvailable
      ? "This is a temporary hold. Start payment before the timer expires."
      : "This is a temporary hold. Payment is not available yet, so the hold will expire."
    : processing ? "Capacity remains protected while the payment or allocation is reconciled. The initial hold timer does not release it."
    : confirmed ? "Your booking is allocated to the exact room shown above."
    : needsSupport ? "The exact-room allocation could not be confirmed. Contact support."
    : "This booking is no longer an active hold.";
  const timer = remainingSeconds === null
    ? "Calculating hold time"
    : remainingSeconds === 0
      ? "Checking hold expiry"
      : `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  return (
    <section className="dc-wrap py-7 sm:py-10">
      <header className="rounded-t-2xl bg-[var(--dc-navy)] px-5 py-7 text-white sm:px-8 sm:py-9">
        <Link href="/account/bookings" className="inline-flex min-h-9 items-center text-xs font-bold text-[var(--dc-highlight)] underline underline-offset-4">Your bookings</Link>
        <h1 className="dc-display mt-2 text-4xl sm:text-6xl">{heading}</h1>
        <p className="mt-3 text-sm leading-6 text-white/85">{booking.property_name} &#183; Room {booking.room_code}</p>
      </header>
      <div className="grid gap-4 rounded-b-2xl border border-t-0 border-[var(--dc-line)] bg-[var(--dc-mist)] p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,.72fr)]">
        <div className="dc-panel">
          <h2 className="font-serif text-2xl text-[var(--ink)]">Room details</h2>
          <dl className="mt-3 divide-y divide-[var(--dc-line)] text-sm">
            <div className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,1.5fr)]">
              <dt className="text-[var(--muted)]">Property</dt><dd className="break-words font-semibold">{booking.property_name}</dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,1.5fr)]">
              <dt className="text-[var(--muted)]">Exact physical room</dt><dd className="break-words font-semibold">{booking.room_type_name} &#183; {booking.room_code}</dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,1.5fr)]">
              <dt className="text-[var(--muted)]">Academic session</dt><dd className="font-semibold">{booking.session_name}</dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,1.5fr)]">
              <dt className="text-[var(--muted)]">Initial hold expiry</dt><dd className="font-semibold">{expiry} (Lagos time)</dd>
            </div>
            {booking.confirmed_check_in && <div className="grid gap-1 py-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,1.5fr)]">
              <dt className="text-[var(--muted)]">Verified check-in</dt><dd className="font-semibold">{booking.confirmed_check_in}</dd>
            </div>}
          </dl>
        </div>
        <aside className="dc-panel">
          <h2 className="font-serif text-2xl text-[var(--ink)]">{activeTimer ? "Time remaining" : "What happens next"}</h2>
          {activeTimer ? (
            <p role="timer" className="mt-3 rounded-xl bg-[var(--dc-mist)] p-4 font-mono text-xl font-bold tabular-nums text-[var(--dc-navy)] sm:text-2xl">{timer}</p>
          ) : null}
          {needsSupport ? <p className="mt-3 font-semibold text-[var(--ink)]">Allocation unconfirmed</p> : null}
          <p role="status" className="mt-3 text-sm leading-6 text-[var(--muted)]">{message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {isHeld && !booking.payment_started_at && checkoutAvailable ? (
              <Link href={`/book/checkout?${new URLSearchParams({ bookingId: booking.booking_id })}`} className="dc-button">Continue to checkout</Link>
            ) : null}
            {isExpired || isPaymentFailed ? (
              <Link href={`/book?${retryQuery.toString()}`}
                onClick={() => sessionStorage.removeItem(holdRequestStorageKey(booking.room_id, booking.academic_session_id))}
                className="dc-button">Check this room again</Link>
            ) : null}
            {needsSupport ? <Link href="/support" className="dc-button">Contact support</Link> : null}
            <Link href="/account/bookings" className="dc-button-outline">View your bookings</Link>
          </div>
        </aside>
      </div>
    </section>
  );
}
