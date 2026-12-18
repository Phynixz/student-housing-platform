import Link from "next/link";
import { Suspense } from "react";
import CheckoutPanel from "@/components/booking/CheckoutPanel";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import { getCurrentAccount } from "@/lib/data/account";
import { canResumeExactRoomCheckout, getStudentCheckouts } from "@/lib/data/exact-room-checkouts";
import { getExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import { getExactRoomBooking } from "@/lib/data/room-bookings";
import { exactRoomCheckoutAvailable, exactRoomCheckoutConfiguration } from "@/lib/payments/paystack";

function Notice({ title, message, href, action }: { title: string; message: string; href: string; action: string }) {
  return <section className="mx-auto max-w-3xl px-4 py-12"><div className="rounded-3xl border border-[#dbe7f0] bg-white p-6 sm:p-9"><h1 className="font-serif text-3xl text-[#102a56]">{title}</h1><p className="mt-3 text-sm leading-6 text-slate-600">{message}</p><Link href={href} className="dc-button mt-5">{action}</Link></div></section>;
}

async function CheckoutContent({ searchParams }: { searchParams: Promise<{ bookingId?: string; paymentSummary?: string }> }) {
  const params = await searchParams;
  const bookingId = params.bookingId;
  if (!bookingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
    return <Notice title="Choose a booking" message="Open a booking from your account to review its payment." href="/account/bookings" action="View bookings" />;
  }
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    const next = `/book/checkout?${new URLSearchParams({ bookingId })}`;
    return <Notice title="Sign in to continue" message="Use the student account that holds this room." href={`/login?next=${encodeURIComponent(next)}`} action="Sign in" />;
  }
  const booking = await getExactRoomBooking(bookingId);
  if (!booking) return <Notice title="Booking unavailable" message="This booking could not be found in your account." href="/account/bookings" action="View bookings" />;
  const summary = await getExactRoomPaymentObligation(booking.booking_id);
  const checkouts = summary.status === "available" ? await getStudentCheckouts(booking.booking_id) : { status: "unavailable" as const };
  const checkout = checkouts.status === "available" ? checkouts.checkouts[0] : undefined;
  const checkoutAvailable = checkouts.status === "available" && exactRoomCheckoutAvailable();
  const canPay = (booking.status === "held" && !booking.payment_started_at) ||
    (Boolean(checkout) && booking.status === "payment_pending" && canResumeExactRoomCheckout(checkout!));
  return <CheckoutPanel booking={booking} email={account.user.email ?? ""} summary={summary} checkoutAvailable={checkoutAvailable} canPay={canPay} canPrepare={booking.status === "held" && !booking.payment_started_at} testMode={checkoutAvailable && exactRoomCheckoutConfiguration().mode === "test"} error={params.paymentSummary === "error"} />;
}

export default function CheckoutPage({ searchParams }: { searchParams: Promise<{ bookingId?: string; paymentSummary?: string }> }) {
  return <div className="student-experience flex min-h-full flex-1 flex-col"><StudentSiteHeader /><main className="dc-journey flex-1"><Suspense fallback={<p role="status" className="mx-auto max-w-3xl px-5 py-12">Loading checkout…</p>}><CheckoutContent searchParams={searchParams} /></Suspense></main><StudentSiteFooter /></div>;
}
