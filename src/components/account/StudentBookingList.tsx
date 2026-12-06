import Link from "next/link";

import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

function bookingMessage(booking: StudentExactRoomBooking) {
  switch (booking.status) {
    case "held":
      return "Your exact room is temporarily held. Payment is not available yet.";
    case "expired":
      return "Your uninitiated hold expired. Check the same room again to retry.";
    case "payment_pending":
    case "reconciliation_required":
      return "Your room remains protected while the payment or booking is reviewed.";
    case "paid_awaiting_allocation":
      return "Payment is recorded, but your room is not confirmed until allocation completes.";
    case "allocated":
      return booking.allocation_id
        ? "Your exact room is confirmed."
        : "Allocation could not be confirmed. Contact support.";
    case "payment_failed":
      return "The payment failed. Check room availability before trying again.";
    case "cancelled":
      return "This booking was cancelled.";
    default:
      return "Check your booking status for the latest information.";
  }
}

export default function StudentBookingList({
  result,
}: {
  result:
    | { status: "available"; bookings: StudentExactRoomBooking[] }
    | { status: "unavailable" };
}) {
  return (
    <section id="bookings" className="mt-8 scroll-mt-24 border-t-2 border-[#102a56] bg-white/70 px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl font-medium text-[#102a56]">
          Your room bookings
        </h2>
        <Link href="/book" className="text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4">
          Plan a booking
        </Link>
      </div>
      {result.status === "unavailable" ? (
        <p role="status" className="mt-4 text-sm text-[#5c6a7d]">
          Booking history is temporarily unavailable. Your bookings have not been removed.
        </p>
      ) : result.bookings.length === 0 ? (
        <p className="mt-4 text-sm text-[#5c6a7d]">
          You have not created an exact-room hold yet.
        </p>
      ) : (
        <div className="mt-4 divide-y divide-[#d8d1c5]">
          {result.bookings.map((booking) => (
            <article key={booking.booking_id} className="grid gap-3 py-5 sm:grid-cols-[1fr_auto]">
              <div>
                <h3 className="font-semibold text-[#102a56]">
                  {booking.property_name} · {booking.room_type_name} · {booking.room_code}
                </h3>
                <p className="mt-1 text-sm text-[#5c6a7d]">
                  {booking.session_name} · {booking.session_starts_on} to {booking.session_ends_on} (end date exclusive)
                </p>
                <p className="mt-2 text-sm text-[#102a56]">{bookingMessage(booking)}</p>
                {booking.payment_status ? (
                  <p className="mt-1 text-xs text-[#5c6a7d]">
                    Payment: {booking.payment_status.replaceAll("_", " ")}
                    {booking.payment_reference ? ` · ${booking.payment_reference}` : ""}
                  </p>
                ) : null}
              </div>
              <Link
                href={`/book/status?bookingId=${encodeURIComponent(booking.booking_id)}`}
                className="h-fit text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4"
              >
                View booking status
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
