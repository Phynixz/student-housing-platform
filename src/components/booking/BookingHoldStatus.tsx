"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { holdRequestStorageKey } from "@/lib/booking/hold-request-key";
import type { ExactRoomBooking } from "@/lib/data/room-bookings";

export default function BookingHoldStatus({ booking }: { booking: ExactRoomBooking }) {
  const router = useRouter();
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (booking.status !== "held" || booking.payment_started_at) return;
    const expiresAt = Date.parse(booking.hold_expires_at);
    function updateCountdown() {
      setRemainingSeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    }
    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    const timer = window.setTimeout(() => router.refresh(), Math.max(0, expiresAt - Date.now() + 1000));
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timer);
    };
  }, [booking.hold_expires_at, booking.payment_started_at, booking.status, router]);

  const isExpired = booking.status === "expired";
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
  const heading = isExpired
    ? "Your uninitiated hold has expired"
    : isHeld
      ? "Your room is temporarily held"
      : booking.status === "allocated" && booking.allocation_confirmed
        ? "Your room is confirmed"
        : booking.status === "paid_awaiting_allocation"
          ? "Allocation is being confirmed"
          : "Your booking status";

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-11">
      <div className="border-t-4 border-[#e8622c] bg-[#102a56] px-5 py-6 text-white sm:px-8 sm:py-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/65">
          Booking status
        </p>
        <h1 className="mt-3 font-serif text-3xl font-medium leading-tight sm:text-4xl">
          {heading}
        </h1>
        <p className="mt-3 text-sm text-white/75">
          {booking.property_name} <span className="px-1 text-[#e8622c]">·</span>
          {booking.room_type_name} <span className="px-1 text-[#e8622c]">·</span>
          Room {booking.room_code}
        </p>
      </div>

      <dl className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)] bg-white/70 px-4 text-sm sm:px-6">
        <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Property</dt>
          <dd className="font-semibold text-[var(--forest)]">{booking.property_name}</dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Exact physical room</dt>
          <dd className="font-semibold text-[var(--forest)]">{booking.room_type_name} · {booking.room_code}</dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Academic session</dt>
          <dd className="font-semibold text-[var(--forest)]">{booking.session_name}</dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Current status</dt>
          <dd className="font-semibold capitalize text-[var(--forest)]">
            {isExpired ? "Expired" : booking.status === "allocated" && !booking.allocation_confirmed ? "Allocation unconfirmed" : booking.status.replaceAll("_", " ")}
          </dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr]">
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Initial hold expiry</dt>
          <dd className="font-semibold text-[var(--forest)]">{expiry} (Lagos time)</dd>
        </div>
      </dl>
      {isHeld && !booking.payment_started_at ? (
        <p role="status" aria-live="polite" className="mt-5 border-l-2 border-[#e8622c] bg-white px-4 py-3 text-sm font-semibold tabular-nums text-[var(--forest)]">
          {remainingSeconds === null
            ? "Calculating hold time…"
            : remainingSeconds === 0
              ? "Checking hold expiry…"
              : `Time remaining: ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}`}
        </p>
      ) : null}
      <p role="status" className="mt-5 max-w-3xl text-sm leading-6 text-[var(--muted)]">
        {isExpired
          ? "This hold no longer reserves capacity. You may check the same room again; it will not be substituted."
          : isHeld
            ? "This is not a paid or confirmed booking. Payment is not available yet, so the hold will expire."
            : booking.status === "payment_pending" || booking.status === "reconciliation_required" || booking.status === "paid_awaiting_allocation"
              ? "Capacity remains protected while the payment or allocation is reconciled. The initial hold timer does not release it."
              : booking.status === "allocated"
                ? booking.allocation_confirmed
                  ? "Your booking is allocated to the exact room shown above."
                  : "The exact-room allocation could not be confirmed. Contact support."
                : "This booking is no longer an active hold."}
      </p>
      <div className="mt-6 flex flex-wrap gap-4">
        {isExpired ? (
          <Link
            href={`/book?${retryQuery.toString()}`}
            onClick={() => sessionStorage.removeItem(holdRequestStorageKey(booking.room_id, booking.academic_session_id))}
            className="inline-flex min-h-11 items-center bg-[#e8622c] px-5 text-sm font-semibold text-white hover:bg-[#cc4d1f]"
          >
            Check this room again
          </Link>
        ) : null}
        <Link
          href="/account#bookings"
          className="inline-flex min-h-11 items-center border border-[#102a56] px-5 text-sm font-semibold text-[#102a56] hover:bg-white"
        >
          View student dashboard
        </Link>
      </div>
    </section>
  );
}
