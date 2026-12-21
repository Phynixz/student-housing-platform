import { reconcileRoomPayment } from "@/app/admin/payments/reconciliation-actions";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { getAdminRoomPaymentGroup, type AdminRoomPayment } from "@/lib/data/admin-room-payments";
import { formatKobo } from "@/lib/data/exact-room-checkouts";

const allocationFilters = [
  { value: "exception", label: "Allocation exceptions" },
  { value: "awaiting", label: "Pending confirmation" },
  { value: "failed", label: "Failed attempts" },
  { value: "cancelled", label: "Cancelled bookings" },
  { value: "confirmed", label: "Confirmed allocations" },
];

export default function AdminRoomPayments({
  result,
}: {
  result: { status: "available"; payments: AdminRoomPayment[] } | { status: "unavailable" };
}) {
  const records =
    result.status === "available"
      ? result.payments.map((payment) => ({ payment, group: getAdminRoomPaymentGroup(payment) }))
      : [];
  const order = allocationFilters.map(({ value }) => value);

  return (
    <section className="admin-section" id="room-payments" aria-labelledby="room-payments-title">
      <h2 id="room-payments-title">Room payments &amp; allocations</h2>
      <p className="admin-section-description">
        Inspect payment evidence and the exact-room outcome for each checkout attempt.
      </p>
      {result.status === "unavailable" ? (
        <p role="status" className="admin-card p-4 text-sm">
          Room payment records are unavailable in this environment.
        </p>
      ) : (
        <AdminRecordTable
          label="Room payments and allocations"
          columns={["Student & room", "Amount", "Payment", "Booking", "Exact allocation"]}
          searchLabel="Search student, property, room or reference"
          filters={allocationFilters}
          empty="There are no exact-room payment attempts."
          records={records
            .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
            .map(({ payment, group }) => ({
              id: payment.reference,
              title: payment.property_name + " room " + payment.room_code,
              status: group,
              searchable: [
                payment.student_name,
                payment.student_id,
                payment.property_name,
                payment.room_code,
                payment.reference,
                payment.session_name,
              ].join(" "),
              cells: [
                <span key="student">
                  {payment.student_name || payment.student_id}
                  <small>
                    {payment.property_name} / Room {payment.room_code} / {payment.session_name}
                  </small>
                </span>,
                <span key="amount">
                  {formatKobo(payment.amount_kobo)}
                  <small className="capitalize">{payment.mode}</small>
                </span>,
                <AdminStatus
                  key="payment"
                  tone={
                    payment.payment_status === "failed"
                      ? "negative"
                      : payment.verified_at
                        ? "positive"
                        : "pending"
                  }
                >
                  {payment.verified_at ? "Verified" : payment.payment_status.replaceAll("_", " ")}
                </AdminStatus>,
                <span key="booking" className="capitalize">
                  {payment.booking_status.replaceAll("_", " ")}
                </span>,
                <AdminStatus
                  key="allocation"
                  tone={
                    payment.allocation_confirmed ? "positive" : group === "exception" ? "negative" : "neutral"
                  }
                >
                  {group === "cancelled" ? "Released" : payment.allocation_confirmed
                    ? "Confirmed"
                    : group === "exception"
                      ? "Exception"
                      : "Unconfirmed"}
                </AdminStatus>,
              ],
              detail: (
                <div className="space-y-3">
                  <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
                    {[
                      ["Reference", payment.reference],
                      ["Attempt status", payment.payment_status.replaceAll("_", " ")],
                      [
                        "Gateway",
                        (payment.gateway_status ?? payment.initialization_status).replaceAll("_", " "),
                      ],
                      [
                        "Verified at",
                        payment.verified_at
                          ? new Date(payment.verified_at).toLocaleString("en-NG", {
                              timeZone: "Africa/Lagos",
                            })
                          : "Awaiting verification",
                      ],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="font-semibold">{label}</dt>
                        <dd className="text-[var(--muted)] [overflow-wrap:anywhere]">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <a href={"/admin/payments/ledger?reference="+encodeURIComponent(payment.reference)} className="admin-row-action">View rent, service fee and split evidence</a>
                  {!payment.allocation_confirmed && group !== "cancelled" ? (
                    <form action={reconcileRoomPayment} className="grid gap-2">
                      <label>
                        Reason for checking this payment
                        <input
                          className="block w-full rounded border p-2"
                          name="reason"
                          required
                          minLength={5}
                          maxLength={500}
                        />
                      </label>
                      <input type="hidden" name="reference" value={payment.reference} />
                      <ActionSubmitButton pendingText="Checking payment…" className="admin-row-action">
                        Verify and reconcile
                      </ActionSubmitButton>
                    </form>
                  ) : null}
                </div>
              ),
            }))}
        />
      )}
    </section>
  );
}
