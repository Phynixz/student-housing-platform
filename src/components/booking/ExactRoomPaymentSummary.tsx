import { preparePaymentSummary, startExactRoomPayment } from "@/app/book/payment-actions";
import { formatKobo } from "@/lib/data/exact-room-checkouts";
import type { ExactRoomPaymentObligation } from "@/lib/data/payment-obligations";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import Link from "next/link";

type Summary =
  | { status: "unavailable" }
  | { status: "available"; obligation: ExactRoomPaymentObligation | null };

export default function ExactRoomPaymentSummary({
  bookingId,
  canPrepare,
  summary,
  error,
  checkoutAvailable = false,
  checkoutMessage,
  recheckReference,
  receiptReference,
  canPay = canPrepare,
}: {
  bookingId: string;
  canPrepare: boolean;
  summary: Summary;
  error: boolean;
  checkoutAvailable?: boolean;
  checkoutMessage?: string;
  recheckReference?: string;
  receiptReference?: string;
  canPay?: boolean;
}) {
  return (
    <section className="dc-wrap pb-7 sm:pb-10" aria-labelledby="payment-summary-heading">
      <div className="dc-panel">
        <h2 id="payment-summary-heading" className="font-serif text-2xl text-[var(--ink)]">Annual payment summary</h2>
        {summary.status === "unavailable" ? (
          <p role="status" className="mt-3 text-sm text-[var(--muted)]">Payment summaries are not available in this environment. No payment can be made yet.</p>
        ) : summary.obligation ? (
          <>
            <dl className="mt-3 divide-y divide-[var(--dc-line)] text-sm">
              {summary.obligation.fee_snapshot.map((fee, index) => (
                <div key={`${fee.label}-${index}`} className="flex justify-between gap-4 py-3">
                  <dt>{fee.label}</dt><dd className="font-semibold tabular-nums">{formatKobo(fee.amount_kobo)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-4 py-3 font-bold">
                <dt>Total due</dt><dd className="tabular-nums">{formatKobo(summary.obligation.amount_kobo)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-[var(--muted)]">This is the full annual accommodation amount, including required property charges.{checkoutAvailable ? "" : " Checkout is not available yet."}</p>
            {checkoutMessage === "error" ? <p role="alert" className="mt-3 text-sm text-red-700">Checkout could not be started or confirmed. Check your booking status before trying again; an uncertain payment remains reserved.</p> : null}
            {checkoutMessage === "pending" ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Checkout is being processed. Your reservation remains protected while it is reconciled.</p> : null}
            {checkoutMessage === "failed" ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Paystack confirmed that this payment did not complete. This booking no longer holds the room; check availability again before starting a new booking.</p> : null}
            {receiptReference ? <Link className="mt-4 inline-flex font-bold underline" href={`/account/payments/receipt?reference=${encodeURIComponent(receiptReference)}`}>View payment receipt</Link> : null}
            {recheckReference ? <p className="mt-4"><a className="font-bold underline" href={`/book/payment/verify?reference=${encodeURIComponent(recheckReference)}`}>Check payment status</a></p> : null}
            {checkoutAvailable && canPay ? (
              <form action={startExactRoomPayment} className="mt-4">
                <input type="hidden" name="bookingId" value={bookingId} />
                <input type="hidden" name="obligationId" value={summary.obligation.id} />
                <ActionSubmitButton className="dc-button" pendingText="Opening secure checkout…">
                  Pay now
                </ActionSubmitButton>
              </form>
            ) : null}
          </>
        ) : canPrepare ? (
          <>
            <p className="mt-3 text-sm text-[var(--muted)]">Prepare your annual rent and required property charges.{checkoutAvailable ? "" : " Checkout is not available yet."}</p>
            {error ? <p role="alert" className="mt-3 text-sm text-red-700">The summary could not be prepared. Your hold may have expired; check its status and try again.</p> : null}
            <form action={preparePaymentSummary} className="mt-4">
              <input type="hidden" name="bookingId" value={bookingId} />
              <ActionSubmitButton className="dc-button" pendingText="Preparing annual total…">
                Prepare payment summary
              </ActionSubmitButton>
            </form>
          </>
        ) : (
          <p className="mt-3 text-sm text-[var(--muted)]">No payment summary was prepared for this booking.</p>
        )}
      </div>
    </section>
  );
}
