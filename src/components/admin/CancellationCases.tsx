import CheckInForm from "./CheckInForm";
import { reviewFinance, decideCancellation, openFailure } from "@/app/admin/payments/finance-actions";
import { adminRest } from "@/lib/admin/rest";
import AdminRecordTable from "./AdminRecordTable";
type Case = {
  id: string;
  booking_id: string;
  student_name: string;
  property_name: string;
  booking_status: string;
  created_at: string;
  status: string;
  refund_status: string;
  reference: string | null;
  mode: string | null;
  confirmed_check_in: string | null;
  check_in_revision: number | null;
  provisional: boolean;
  paid_at: string | null;
  paid_kobo: number | null;
  processing_fee_kobo: number | null;
  landlord_expected_kobo: number | null;
  agency_expected_kobo: number | null;
  landlord_received_kobo: number | null;
  agency_received_kobo: number | null;
  suggested_kobo: number | null;
  suggested_bps: number | null;
  policy: string | null;
  reported_cause: string;
  reason: string;
  feedback: string | null;
  decision: string | null;
  cause: string | null;
  check_in: string | null;
  rule: string | null;
  refund_kobo: number | null;
  agency_kobo: number | null;
  landlord_kobo: number | null;
  decided_at: string | null;
  staff_id: string | null;
  evidence: string | null;
};
const money = (n: number | null) =>
  n === null
    ? "Unconfirmed"
    : new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(n / 100);
const field = "block w-full mt-1 rounded border bg-white p-2";
function Failures() {
  return (
    <>
      <option value="landlord_failure">Confirmed landlord failure</option>
      <option value="agency_failure">Confirmed agency failure</option>
    </>
  );
}
function Fields({ row: r }: { row: Case }) {
  return (
    <>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="previous" value={r.status} />
      <label>
        Response to student
        <textarea name="feedback" minLength={5} maxLength={600} required className={field} />
      </label>
    </>
  );
}
function Review({ row: r, owner }: { row: Case; owner: boolean }) {
  return (
    <div className="grid gap-3 text-sm break-words">
      <p>
        {r.student_name} · {r.booking_id} · {r.booking_status} · {r.created_at}
      </p>
      <p>
        {r.reported_cause.replaceAll("_", " ")} · {r.reason}
      </p>
      <div className="rounded-lg bg-slate-50 p-3 space-y-1">
        <p>
          {r.reference ?? "No checkout"} · {r.mode} · Paid {money(r.paid_kobo)} {r.paid_at} · Paystack{" "}
          {money(r.processing_fee_kobo)}
        </p>
        <p>
          Landlord split {money(r.landlord_expected_kobo)} · Received {money(r.landlord_received_kobo)}
        </p>
        <p>
          Agency split {money(r.agency_expected_kobo)} · Received {money(r.agency_received_kobo)}
        </p>
        {r.decision ? (
          <>
            <p>
              Decision {r.decision} · {r.cause} · Check-in {r.check_in} · {r.rule} · Refund{" "}
              {money(r.refund_kobo)}
            </p>
            <p>
              Proportional refund allocation · Landlord {money(r.landlord_kobo)} · Agency{" "}
              {money(r.agency_kobo)}
            </p>
            <p>
              {r.evidence} · {r.staff_id} · {r.decided_at}
            </p>
          </>
        ) : (
          <p>
            {r.provisional
              ? "Provisional · Agency check-in confirmation required"
              : "Verified check-in " + r.confirmed_check_in}{" "}
            ·{" "}
            {r.provisional
              ? "Calculation pending"
              : r.paid_kobo == null
                ? "Verify payment first or release an unpaid hold without refund"
                : r.suggested_bps == null
                  ? "Manual review"
                  : money(r.suggested_kobo) + " (" + r.suggested_bps / 100 + "%)"}{" "}
            · {r.policy?.replaceAll("_", " ")}
          </p>
        )}
      </div>
      {r.feedback && <p>{r.feedback}</p>}
      {r.status === "open" && (
        <form action={reviewFinance} className="grid gap-2">
          <Fields row={r} />
          <button name="status" value="reviewing" className="admin-row-action justify-self-start">
            Start review
          </button>
        </form>
      )}
      {r.status !== "closed" && (
        <CheckInForm booking={r.booking_id} date={r.confirmed_check_in} revision={r.check_in_revision} />
      )}
      {r.status !== "closed" && owner && r.confirmed_check_in && (
        <form action={decideCancellation} className="grid gap-3 border-t pt-3">
          <h4 className="font-bold">Final agency decision</h4>
          <p>
            The estimate uses the verified date and student policy. Changing the cause recalculates the
            amount. Confirmed failure requires 100%. Within 48 hours and at least 7 days ahead qualifies for
            100%. Otherwise the rates are 90% over 30 days, 75% for 15–30 and 50% for 7–14. A change of mind
            after check-in qualifies for 0%.
          </p>
          <label>
            Verified cause
            <select
              name="cause"
              className={field}
              required
              defaultValue={r.reported_cause === "unavailable" ? "" : r.reported_cause}
            >
              <option value="">Choose after review</option>
              <option value="change_of_mind">Change of mind</option>
              <option value="defect">Serious defect</option>
              <option value="misrepresentation">Misrepresentation</option>
              <option value="breach">Landlord breach</option>
              <Failures />
            </select>
          </label>
          <label>
            Verified check-in date
            <input
              className={field}
              type="date"
              name="arrival"
              required
              readOnly
              value={r.confirmed_check_in}
            />
          </label>
          <label>
            Manual refund (₦) for late requests, documented post-arrival claims or missing payment times only
            <input
              className={field}
              name="manual"
              type="number"
              min="0"
              max={r.paid_kobo == null ? undefined : r.paid_kobo / 100}
              step="0.01"
            />
          </label>
          <label>
            Internal evidence and decision reason
            <textarea required name="reason" minLength={5} maxLength={500} className={field} />
          </label>
          <Fields row={r} />
          <label>
            Decision
            <select required name="decision" className={field}>
              <option value="">Select a decision</option>
              <option value="approved">Cancel booking and approve eligible amount</option>
              <option value="rejected">Decline cancellation</option>
            </select>
          </label>
          <label>
            <input required type="checkbox" name="confirmed" /> I verified the evidence and check-in date.
            Approval releases the room immediately. Refund payments remain disabled.
          </label>
          <button className="admin-row-action justify-self-start">Record final decision</button>
        </form>
      )}
    </div>
  );
}
export default async function CancellationCases({
  owner,
  propertyId,
}: {
  owner: boolean;
  propertyId?: string;
}) {
  const rows = await adminRest<Case[]>(
    "cancellation_register?order=status.desc,created_at.desc" +
      (propertyId ? "&property_id=eq." + propertyId : ""),
  );
  return (
    <>
      <p className="admin-section-description">
        Only owners can approve cancellations. Approval records the refund liability and releases the room.
      </p>
      <button disabled className="rounded border px-3 py-2 text-sm opacity-60">
        Refund payments disabled
      </button>
      <details className="my-4">
        <summary className="font-semibold cursor-pointer">Open an agency or landlord failure case</summary>
        <form action={openFailure} className="mt-3 grid gap-3 text-sm">
          <label>
            Booking ID
            <input required name="booking" className={field} />
          </label>
          <label>
            Cause
            <select required name="cause" className={field}>
              <option value="">Select cause</option>
              <Failures />
            </select>
          </label>
          <label>
            Description visible to the student
            <textarea name="reason" minLength={5} maxLength={500} required className={field} />
          </label>
          <button className="admin-row-action justify-self-start">Open case</button>
        </form>
      </details>
      <AdminRecordTable
        label="Cancellation requests"
        columns={["Property", "Student", "Payment", "Refund status"]}
        searchLabel="Search booking, student, reference or property"
        empty="No cancellation requests."
        filters={["open", "reviewing", "closed"].map((value) => ({ value, label: value }))}
        records={rows.map((r) => ({
          id: r.id,
          title: r.property_name + " · " + r.student_name,
          status: r.status,
          searchable: [r.reference, r.student_name, r.property_name, r.booking_id, r.id].join(" "),
          cells: [r.property_name, r.student_name, money(r.paid_kobo), r.refund_status.replaceAll("_", " ")],
          detail: <Review row={r} owner={owner} />,
        }))}
      />
    </>
  );
}
