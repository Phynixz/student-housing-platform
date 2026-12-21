import Link from "next/link";
import { Suspense } from "react";

import BookingHoldStatus from "@/components/booking/BookingHoldStatus";
import ExactRoomPaymentSummary from "@/components/booking/ExactRoomPaymentSummary";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import { getCurrentAccount } from "@/lib/data/account";
import { canRecheckExactRoomPayment, canResumeExactRoomCheckout, getStudentCheckouts, isVerifiedCheckout } from "@/lib/data/exact-room-checkouts";
import { getExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import { getBookingDates, getExactRoomBooking } from "@/lib/data/room-bookings";
import { exactRoomCheckoutAvailable } from "@/lib/payments/paystack";

function BookingStatusNotice({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-9 sm:px-6 sm:py-12">
      <div className="dc-panel">
        <h1 className="dc-display text-4xl text-[var(--ink)]">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{description}</p>
        <Link href={href} className="mt-5 inline-flex min-h-11 items-center rounded-md bg-[var(--ink)] px-4 text-sm font-semibold text-white hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]">
          {action}
        </Link>
      </div>
    </section>
  );
}

async function StatusContent({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string; id?: string; paymentSummary?: string; checkout?: string }>;
}) {
  const params = await searchParams;
  const bookingId = params.bookingId ?? params.id;
  const account = await getCurrentAccount();
  if (!account.user) {
    const returnTo = bookingId
      ? `/book/status?${new URLSearchParams({ bookingId })}`
      : "/account/bookings";
    return (
      <BookingStatusNotice
        title="Sign in to view your booking"
        description="Use the student account you used to create the room hold."
        href={`/login?next=${encodeURIComponent(returnTo)}`}
        action="Sign in"
      />
    );
  }
  if (!bookingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
    return (
      <BookingStatusNotice
        title="Booking reference missing or invalid"
        description="Open the booking from your account to see its latest status."
        href="/account/bookings"
        action="View your bookings"
      />
    );
  }
  const booking = await getExactRoomBooking(bookingId);
  if (!booking) {
    return (
      <BookingStatusNotice
        title="Booking unavailable"
        description="This booking could not be found in your account. Browse your bookings to check the reference."
        href="/account/bookings"
        action="View your bookings"
      />
    );
  }
  const [summary,dates] = await Promise.all([
    getExactRoomPaymentObligation(booking.booking_id),
    getBookingDates().catch(() => []),
  ]);
  const checkIn=dates.find(d=>d.booking_id===booking.booking_id)?.check_in;
  const checkouts = summary.status === "available" ? await getStudentCheckouts(booking.booking_id) : { status: "unavailable" as const };
  const checkout = checkouts.status === "available" ? checkouts.checkouts[0] : undefined;
  const checkoutAvailable = checkouts.status === "available" && exactRoomCheckoutAvailable();
  return (
    <>
      <BookingHoldStatus key={booking.booking_id} booking={{...booking,confirmed_check_in:checkIn}} checkoutAvailable={checkoutAvailable} />
      <ExactRoomPaymentSummary
        bookingId={booking.booking_id}
        canPrepare={booking.status === "held" && !booking.payment_started_at}
        summary={summary}
        error={params.paymentSummary === "error"}
        checkoutAvailable={checkoutAvailable}
        checkoutMessage={params.checkout}
        canPay={(booking.status === "held" && !booking.payment_started_at)
          || (Boolean(checkout) && booking.status === "payment_pending"
            && canResumeExactRoomCheckout(checkout!))}
        recheckReference={checkout && canRecheckExactRoomPayment(checkout, booking.status) ? checkout.reference : undefined}
        receiptReference={checkout && isVerifiedCheckout(checkout) ? checkout.reference : undefined}
      />
    </>
  );
}

export default function BookingStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string; id?: string; paymentSummary?: string; checkout?: string }>;
}) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <main className="dc-journey flex-1">
        <Suspense fallback={<p role="status" className="mx-auto max-w-3xl px-5 py-12">Loading booking status…</p>}>
          <StatusContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
