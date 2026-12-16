import Link from "next/link";
import { Suspense } from "react";

import PrintReceiptButton from "@/components/account/PrintReceiptButton";
import { getCurrentAccount } from "@/lib/data/account";
import { formatKobo, getStudentCheckouts, isVerifiedCheckout } from "@/lib/data/exact-room-checkouts";
import { getExactRoomBooking } from "@/lib/data/room-bookings";

async function ReceiptContent({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { reference } = await searchParams;
  const account = await getCurrentAccount();
  if (!account.user || account.profile?.role !== "student") {
    return <main className="dc-wrap py-12"><p>Sign in with your student account to view this receipt.</p><Link className="underline" href="/login">Sign in</Link></main>;
  }
  if (!reference || !/^dccr_[a-f0-9]{32}$/.test(reference)) {
    return <main className="dc-wrap py-12">A valid payment reference is required.</main>;
  }
  const result = await getStudentCheckouts(undefined, reference);
  const checkout = result.status === "available" ? result.checkouts[0] : undefined;
  if (!checkout || !isVerifiedCheckout(checkout)) {
    return <main className="dc-wrap py-12">A verified payment receipt is not available for this reference.</main>;
  }
  const booking = await getExactRoomBooking(checkout.booking_id);
  if (!booking) return <main className="dc-wrap py-12">Booking details are unavailable for this receipt.</main>;
  return (
    <main className="dc-wrap py-6 sm:py-10">
      <article className="dc-panel mx-auto max-w-2xl">
        <p className="dc-kicker">De Crown Cottage</p>
        <h1 className="mt-2 font-serif text-3xl">Verified payment receipt</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">Payment received. Accommodation is confirmed only when the exact-room allocation is confirmed.</p>
        <dl className="mt-5 divide-y divide-[var(--dc-line)] text-sm">
          <div className="py-3"><dt>Reference</dt><dd className="font-mono font-semibold [overflow-wrap:anywhere]">{checkout.reference}</dd></div>
          <div className="py-3"><dt>Property and room</dt><dd className="font-semibold">{booking.property_name} · {booking.room_code}</dd></div>
          <div className="py-3"><dt>Academic session</dt><dd className="font-semibold">{booking.session_name}</dd></div>
          <div className="py-3"><dt>Verified at</dt><dd className="font-semibold">{new Date(checkout.verified_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })} (Lagos time)</dd></div>
          {checkout.exact_room_payment_obligations.fee_snapshot.map((fee, index) => (
            <div key={`${fee.label}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3"><dt>{fee.label}</dt><dd>{formatKobo(fee.amount_kobo)}</dd></div>
          ))}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 font-bold"><dt>Amount paid</dt><dd>{formatKobo(checkout.exact_room_payment_obligations.amount_kobo)}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-3 border-t border-[var(--dc-line)] pt-4 print:hidden">
          <PrintReceiptButton />
          <Link className="dc-button-outline" href={`/book/status?bookingId=${encodeURIComponent(booking.booking_id)}`}>View booking</Link>
        </div>
      </article>
    </main>
  );
}

export default function PaymentReceiptPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  return <Suspense fallback={<p role="status">Loading receipt…</p>}><ReceiptContent searchParams={searchParams} /></Suspense>;
}
