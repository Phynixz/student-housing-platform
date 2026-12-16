import Link from "next/link";

import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";
import { formatKobo, isVerifiedCheckout, type StudentCheckout } from "@/lib/data/exact-room-checkouts";

export default function StudentPaymentAttempts({
  result,
  checkouts,
}: {
  result:
    | { status: "available"; bookings: StudentExactRoomBooking[] }
    | { status: "unavailable" };
  checkouts?: { status: "available"; checkouts: StudentCheckout[] } | { status: "unavailable" };
}) {
  const attempts = result.status === "available"
    ? result.bookings.filter((booking) => booking.payment_status !== null)
    : [];

  return (
    <section className="mt-8 scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
      <h2 className="text-xl font-bold text-[var(--forest)]">Latest room-booking payments</h2>
      {checkouts?.status === "unavailable" ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Payment amounts and receipts are temporarily unavailable.</p> : null}
      {result.status === "unavailable" ? (
        <p role="status" className="mt-5 text-sm text-[var(--muted)]">
          Room-booking payments are temporarily unavailable. Try again later.
        </p>
      ) : attempts.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--muted)]">No room-booking payments are recorded yet.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">
            This shows the latest payment attempt for each room booking.
          </p>
          <div className="mt-4 divide-y divide-[var(--border)]">
            {attempts.map((booking) => {
              const checkout = checkouts?.status === "available"
                ? checkouts.checkouts.find((item) => item.booking_id === booking.booking_id)
                : undefined;
              return (
              <article key={booking.booking_id} className="py-4">
                <p className="font-bold text-[var(--forest)]">{booking.property_name} · Room {booking.room_code}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">{booking.session_name}</p>
                <p className="mt-1 text-sm capitalize text-[var(--forest)]">
                  Payment: {booking.payment_status?.replaceAll("_", " ")}
                </p>
                {booking.payment_reference ? (
                  <p className="mt-1 break-all text-xs text-[var(--muted)]">Reference: {booking.payment_reference}</p>
                ) : null}
                {checkout ? <p className="mt-1 text-sm">Annual total: {formatKobo(checkout.exact_room_payment_obligations.amount_kobo)}</p> : null}
                {checkout?.gateway_status === "failed" && !isVerifiedCheckout(checkout) ? (
                  <p className="mt-1 text-sm">Paystack reports a failed payment. The reservation remains protected while it is reconciled.</p>
                ) : null}
                {checkout && isVerifiedCheckout(checkout) ? (
                  <Link href={`/account/payments/receipt?reference=${encodeURIComponent(checkout.reference)}`} className="mt-3 mr-4 inline-flex font-bold text-[var(--forest)] underline underline-offset-4">View receipt</Link>
                ) : null}
                <Link
                  href={`/book/status?bookingId=${encodeURIComponent(booking.booking_id)}`}
                  className="mt-3 inline-flex font-bold text-[var(--forest)] underline underline-offset-4"
                >
                  View booking status
                </Link>
              </article>
            );})}
          </div>
        </>
      )}
    </section>
  );
}
