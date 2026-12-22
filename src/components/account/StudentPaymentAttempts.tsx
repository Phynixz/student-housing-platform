import Link from "next/link";

import type { BookingAttempt, StudentExactRoomBooking } from "@/lib/data/room-bookings";
import { formatKobo, isVerifiedCheckout, type StudentCheckout } from "@/lib/data/exact-room-checkouts";

export default function StudentPaymentAttempts({
  history,
  result,
  checkouts,
}: {
  history?: BookingAttempt[] | null;
  result: { status: "available"; bookings: StudentExactRoomBooking[] } | { status: "unavailable" };
  checkouts?: { status: "available"; checkouts: StudentCheckout[] } | { status: "unavailable" };
}) {
  const attempts =
    result.status === "available"
      ? result.bookings.flatMap((booking) =>
          (
            history ??
            (booking.payment_status
              ? [
                  {
                    booking_id: booking.booking_id,
                    provider_reference: booking.payment_reference,
                    status: booking.payment_status,
                    created_at: booking.created_at,
                  },
                ]
              : [])
          )
            .filter((row) => row.booking_id === booking.booking_id)
            .map((row) => ({
              ...booking,
              payment_status: row.status,
              payment_reference: row.provider_reference,
              attempted_at: row.created_at,
            })),
        )
      : [];

  return (
    <section className="mt-8 scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
      <h2 className="text-xl font-bold text-[var(--forest)]">
        {history ? "Room payment history" : "Latest room-booking payments"}
      </h2>
      {checkouts?.status === "unavailable" ? (
        <p role="status" className="mt-3 text-sm text-[var(--muted)]">
          Payment amounts and receipts are temporarily unavailable.
        </p>
      ) : null}
      {history === null || result.status === "unavailable" ? (
        <p role="status" className="mt-5 text-sm text-[var(--muted)]">
          Room-booking payments are temporarily unavailable. Try again later.
        </p>
      ) : attempts.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--muted)]">No room-booking payments are recorded yet.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-[var(--muted)]">
            All attempts are grouped by room booking, newest first.
          </p>
          <div className="mt-4 divide-y divide-[var(--border)]">
            {attempts.map((booking) => {
              const checkout =
                checkouts?.status === "available"
                  ? checkouts.checkouts.find(
                      (item) =>
                        item.booking_id === booking.booking_id &&
                        item.reference === booking.payment_reference,
                    )
                  : undefined;
              return (
                <article key={booking.payment_reference} className="student-payment-row">
                 <div>
                  <p className="font-bold text-[var(--forest)]">
                    {booking.property_name} · Room {booking.room_code}
                  </p>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {booking.session_name} ·{" "}
                    {new Date(booking.attempted_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                  </p>
                  <p className="mt-1 text-sm capitalize text-[var(--forest)]">
                    Payment: {booking.payment_status?.replaceAll("_", " ")}
                  </p>
                  {booking.payment_reference ? (
                    <p className="mt-1 break-all text-xs text-[var(--muted)]">
                      Reference: {booking.payment_reference}
                    </p>
                  ) : null}
                  {checkout ? (
                    <p className="mt-1 text-sm">
                      Annual total: {formatKobo(checkout.exact_room_payment_obligations.amount_kobo)}
                    </p>
                  ) : null}
                 </div>
                 <div>
                  {checkout?.gateway_status === "failed" && !isVerifiedCheckout(checkout) ? (
                    <p className="mt-1 text-sm">
                      The payment did not complete. Check booking status for the current reservation state.
                    </p>
                  ) : null}
                  {checkout && isVerifiedCheckout(checkout) ? (
                    <Link
                      href={`/account/payments/receipt?reference=${encodeURIComponent(checkout.reference)}`}
                      className="mt-3 mr-4 inline-flex font-bold text-[var(--forest)] underline underline-offset-4"
                    >
                      View receipt
                    </Link>
                  ) : null}
                  <Link
                    href={`/book/status?bookingId=${encodeURIComponent(booking.booking_id)}`}
                    className="mt-3 inline-flex font-bold text-[var(--forest)] underline underline-offset-4"
                  >
                    View booking status
                  </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
