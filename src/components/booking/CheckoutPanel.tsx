import Link from "next/link";
import { preparePaymentSummary, startExactRoomPayment } from "@/app/book/payment-actions";
import CheckoutHoldTimer from "@/components/booking/CheckoutHoldTimer";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { formatKobo } from "@/lib/data/exact-room-checkouts";
import type { ExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import type { ExactRoomBooking } from "@/lib/data/room-bookings";

export default function CheckoutPanel({ booking, email, summary, checkoutAvailable, canPay, canPrepare, testMode, error }: {
  booking: ExactRoomBooking;
  email: string;
  summary: { status: "unavailable" } | { status: "available"; obligation: ExactRoomPaymentObligation | null };
  checkoutAvailable: boolean;
  canPay: boolean;
  canPrepare: boolean;
  testMode: boolean;
  error: boolean;
}) {
  const statusHref = `/book/status?${new URLSearchParams({ bookingId: booking.booking_id })}`;
  const obligation = summary.status === "available" ? summary.obligation : null;
  return <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
    <Link href={statusHref} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#214f78] hover:underline">← Back to booking</Link>
    <div className="mt-4 overflow-hidden rounded-[1.75rem] border border-[#dbe7f0] bg-white shadow-[0_22px_60px_-38px_rgba(16,42,86,.35)]">
      <header className="bg-[#102a56] px-5 py-7 text-white sm:px-9 sm:py-9">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#a9d8ed]">De Crown Cottage · checkout</p>
        <h1 className="mt-2 font-serif text-3xl font-medium sm:text-5xl">Your room, one step closer.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80">Review your room and annual charges, then choose how to pay.</p>
      </header>
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(20rem,.8fr)]">
        <div className="space-y-6 p-5 sm:p-9">
          {testMode ? <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Test payment mode is active. This checkout does not collect a live payment.</p> : null}
          {booking.status === "held" && !booking.payment_started_at ? <CheckoutHoldTimer expiresAt={booking.hold_expires_at} /> : null}
          <div><p className="text-xs font-bold uppercase tracking-[.13em] text-[#52708a]">Your selection</p><h2 className="mt-2 font-serif text-2xl text-[#102a56]">{booking.property_name}</h2><p className="mt-1 text-sm text-slate-600">{booking.room_type_name} · Room {booking.room_code}</p><p className="mt-1 text-sm text-slate-600">{booking.session_name}</p></div>
          <div className="rounded-2xl border border-[#e1ebf1] p-4 sm:p-5"><p className="text-xs font-bold uppercase tracking-[.13em] text-[#52708a]">Paying as</p><p className="mt-2 break-all text-sm font-semibold text-[#102a56]">{email || "Student account"}</p><p className="mt-1 text-xs leading-5 text-slate-500">Your booking is linked to this student account.</p></div>
          <div className="rounded-2xl border border-[#dbe8e2] bg-[#f3f9f6] p-4 text-sm leading-6 text-[#245a4a]"><p className="font-semibold">Secure online payment</p><p className="mt-1">You’ll enter your payment details on a secure payment page. Your room is confirmed only after payment is verified and your allocation is complete.</p></div>
        </div>
        <aside className="border-t border-[#e5edf2] bg-[#f6f9fc] p-5 sm:p-9 lg:border-l lg:border-t-0">
          <p className="text-xs font-bold uppercase tracking-[.13em] text-[#52708a]">Annual charges</p>
          <h2 className="mt-2 font-serif text-2xl text-[#102a56]">Payment summary</h2>
          {summary.status === "unavailable" ? <p role="status" className="mt-4 text-sm leading-6 text-slate-600">Your payment summary is temporarily unavailable. Return to your booking and try again.</p> : obligation ? <>
            <dl className="mt-5 divide-y divide-[#dfe9f0] text-sm">{obligation.fee_snapshot.map((fee, index) => <div key={`${fee.label}-${index}`} className="flex justify-between gap-4 py-3"><dt className="min-w-0 break-words text-slate-600">{fee.label}</dt><dd className="shrink-0 font-semibold tabular-nums text-[#102a56]">{formatKobo(fee.amount_kobo)}</dd></div>)}</dl>
            <div className="mt-3 flex items-end justify-between gap-3 border-t border-[#b8cfdd] pt-5"><span className="text-sm font-semibold text-[#102a56]">Total due</span><strong className="text-right text-2xl tabular-nums text-[#102a56]">{formatKobo(obligation.amount_kobo)}</strong></div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Full annual amount, including required property charges.</p>
            {checkoutAvailable && canPay ? <form action={startExactRoomPayment} className="mt-6"><input type="hidden" name="bookingId" value={booking.booking_id} /><input type="hidden" name="obligationId" value={obligation.id} /><ActionSubmitButton pendingText="Opening payment…" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#e45e2d] px-4 py-3 text-sm font-bold text-white hover:bg-[#c94e1d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]">Proceed to payment →</ActionSubmitButton></form> : <><button type="button" disabled aria-describedby="payment-unavailable" className="mt-6 inline-flex min-h-12 w-full cursor-not-allowed items-center justify-center rounded-xl bg-slate-200 px-4 py-3 text-sm font-bold text-slate-600">Proceed to payment →</button><p id="payment-unavailable" role="status" className="mt-3 rounded-xl bg-white p-4 text-sm leading-6 text-slate-600">{booking.status === "expired" ? "Your room hold has expired. Check room availability and start a new booking to continue." : checkoutAvailable ? "Payment cannot be started from this booking’s current status. Check your booking for the next step." : "Online payment is currently unavailable. Please try again later or contact support."}</p>{booking.status === "expired" ? <Link href="/explore" className="mt-3 inline-flex text-sm font-semibold text-[#214f78] underline underline-offset-4">Explore available rooms</Link> : null}</>}
          </> : canPrepare ? <><p className="mt-4 text-sm leading-6 text-slate-600">Prepare the exact annual amount for this room before continuing.</p>{error ? <p role="alert" className="mt-3 text-sm text-rose-700">The summary could not be prepared. Check your hold and try again.</p> : null}<form action={preparePaymentSummary} className="mt-5"><input type="hidden" name="bookingId" value={booking.booking_id} /><input type="hidden" name="returnTo" value="checkout" /><ActionSubmitButton pendingText="Preparing summary…" className="dc-button w-full">Prepare payment summary</ActionSubmitButton></form></> : <p className="mt-4 text-sm leading-6 text-slate-600">No payment summary is available for this booking. Check your booking status.</p>}
          <Link href={statusHref} className="mt-5 inline-flex text-sm font-semibold text-[#214f78] underline underline-offset-4">View booking status</Link>
        </aside>
      </div>
    </div>
  </section>;
}
