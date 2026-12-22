import Link from "next/link";

import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

const bookingLabels: Record<string, string> = {
  held: "Temporary hold",
  expired: "Hold expired",
  payment_pending: "Payment pending",
  reconciliation_required: "Under review",
  paid_awaiting_allocation: "Awaiting room confirmation",
  payment_failed: "Payment failed",
  cancelled: "Cancelled",
};

function bookingMessage(booking: StudentExactRoomBooking) {
  switch (booking.status) {
    case "held":
      return "Your exact room is temporarily held. Check its status for payment availability and the hold deadline.";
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
  preview = false,
}: {
  result:
    | { status: "available"; bookings: StudentExactRoomBooking[] }
    | { status: "unavailable" };
  preview?: boolean;
}) {
  const bookings = result.status === "available" ? result.bookings : [];
  const visibleBookings = preview ? bookings.slice(0, 2) : bookings;
  if (preview && result.status === "available" && bookings.length === 0) return null;

  return (
    <section id="bookings" className="dc-panel mt-7 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {preview ? "Recent bookings" : "Your room bookings"}
        </h2>
        <Link href={preview ? "/account/bookings" : "/book"} className="dc-button-outline">
          {preview ? "View all bookings" : "Start a booking"}
        </Link>
      </div>
      {result.status === "unavailable" ? (
        <p role="status" className="mt-4 text-sm text-[#5c6a7d]">
          Booking history is temporarily unavailable. Check again in a moment.
        </p>
      ) : result.bookings.length === 0 ? (
        <p className="mt-4 text-sm text-[#5c6a7d]">
          Your room holds and confirmed bookings will appear here. Start a booking to choose a room and check availability for your academic session.
        </p>
      ) : (
        <div className="student-booking-list">
          {visibleBookings.map((booking) => {
            const confirmed = booking.status === "allocated" && Boolean(booking.allocation_id);
            const label = booking.status === "allocated"
              ? confirmed ? "Confirmed" : "Allocation unconfirmed"
              : bookingLabels[booking.status] ?? "Check status";
            return (
            <article id={"booking-"+booking.booking_id} key={booking.booking_id} className="student-booking-row">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="break-words text-base font-semibold text-[var(--ink)]">{booking.property_name}</h3>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${confirmed ? "bg-emerald-100 text-emerald-900" : booking.status === "held" ? "bg-amber-100 text-amber-950" : "bg-[var(--dc-mist)] text-[var(--dc-navy)]"}`}>{label}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-[var(--ink)]">Room {booking.room_code} · {booking.room_type_name}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                  {booking.session_name} · {booking.session_starts_on} to {booking.session_ends_on} (end date exclusive)
                </p>
                <p className="mt-2 text-sm text-[#102a56]">{bookingMessage(booking)}</p>
                {booking.payment_status ? (
                  <p className="mt-1 break-all text-xs text-[#5c6a7d]">
                    Payment: {booking.payment_status.replaceAll("_", " ")}
                    {booking.payment_reference ? ` · ${booking.payment_reference}` : ""}
                  </p>
                ) : null}
              </div>
              <div className="student-booking-actions">
              <Link className="dc-button-outline" href={"/account/bookings/" + encodeURIComponent(booking.booking_id)}>Booking details</Link>
              <Link
                href={`/book/status?bookingId=${encodeURIComponent(booking.booking_id)}`}
                className="student-text-link"
              >
                View booking status
              </Link>
              </div>
            </article>
          );})}
        </div>
      )}
    </section>
  );
}
