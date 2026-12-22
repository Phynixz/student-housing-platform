import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import StudentWorkspace from "@/components/account/StudentWorkspace";
import { getCurrentAccount } from "@/lib/data/account";
import { getBookingDates, getStudentExactRoomBookings, getExactRoomBooking } from "@/lib/data/room-bookings";
import { formatKobo, getStudentCheckouts, isVerifiedCheckout } from "@/lib/data/exact-room-checkouts";

type Props = { params: Promise<{id:string}> };

async function Details({ params }: Props) {
  const [{ id }, { user, profile }] = await Promise.all([params, getCurrentAccount()]);
  if (!user) redirect("/login?next=" + encodeURIComponent("/account/bookings/" + id));
  if (profile?.role !== "student") redirect("/account");
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  const result = await getStudentExactRoomBookings();
  if (result.status === "unavailable") return <p role="status" className="dc-panel">Booking details are temporarily unavailable. <Link href="/account/bookings">All bookings</Link></p>;
  const booking = result.bookings.find(entry => entry.booking_id === id);
  if (!booking) notFound();

  const [detail, dates, payments] = await Promise.all([
    getExactRoomBooking(booking.booking_id), getBookingDates(), getStudentCheckouts(booking.booking_id),
  ]);
  if (!detail) notFound();
  const confirmed = detail.status === "allocated" && detail.allocation_confirmed;
  const checkIn = dates.find(row => row.booking_id === id)?.check_in;
  const verified = payments.status === "available" ? payments.checkouts.find(isVerifiedCheckout) : undefined;
  const statusHref = "/book/status?bookingId=" + id;
  return (
    <StudentWorkspace active="bookings" name={profile.full_name || user.user_metadata?.full_name || "Student"}>
      <Link className="student-text-link" href="/account/bookings">← All bookings</Link>
      <section className="dc-panel">
        <div className="student-booking-heading">
          <div>
            <p className="student-overline">{confirmed ? "Room confirmed" : detail.status === "allocated" ? "Allocation unconfirmed" : detail.status.replaceAll("_"," ")}</p>
            <h2>{booking.property_name} · Room {detail.room_code}</h2>
          </div>
          <Link className="dc-button" href={statusHref}>{detail.status === "held" ? "Continue booking" : "View booking status"}</Link>
        </div>
        <dl className="student-booking-facts">
          <div><dt>Room type</dt><dd>{detail.room_type_name}</dd></div>
          <div><dt>Academic session</dt><dd>{booking.session_name}</dd></div>
          <div><dt>Check-in</dt><dd>{checkIn ?? "No date confirmed"}</dd></div>
          <div><dt>Session dates</dt><dd>{booking.session_starts_on} to {booking.session_ends_on} (exclusive)</dd></div>
          <div><dt>Booking reference</dt><dd>{booking.booking_id}</dd></div>
          <div><dt>Payment</dt><dd>{verified ? "Verified · " + formatKobo(verified.exact_room_payment_obligations.amount_kobo) : booking.payment_status?.replaceAll("_"," ") ?? "No payment recorded"}</dd></div>
        </dl>
        <nav aria-label="Booking actions" className="flex flex-wrap gap-x-5">
          {confirmed && <Link href="/account/stays" className="student-text-link">Stay requests and documents</Link>}
          {verified && <Link className="student-text-link" href={"/account/payments/receipt?reference=" + encodeURIComponent(verified.reference)}>View receipt</Link>}
          <Link className="student-text-link" href="/account/payments">Payment history</Link>
          <Link className="student-text-link" href={"/account/cancellations?bookingId=" + id}>Cancellations</Link>
        </nav>
      </section>
    </StudentWorkspace>
  );
}

export default function StudentBookingPage(props: Props) {
  return <Suspense fallback={<p className="dc-panel" role="status">Loading booking…</p>}><Details {...props}/></Suspense>;
}
