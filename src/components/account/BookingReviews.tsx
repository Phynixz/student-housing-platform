import { requestReview } from "@/app/account/bookings/review-actions";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

export default async function BookingReviews({ bookings, selectedId }: { bookings: StudentExactRoomBooking[]; selectedId?: string }) {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") return null;
  const reviews = await supabaseSecretRest<
    {
      id: string;
      created_at: string;
      refund_status: string;
      provisional: boolean;
      confirmed_check_in: string | null;
      check_in: string | null;
      refund_kobo: number | null;
      reason: string;
      feedback: string | null;
      booking_id: string;
    }[]
  >(
    "cancellation_register?select=id,created_at,provisional,confirmed_check_in,check_in,refund_status,refund_kobo,reason,feedback,booking_id&student_id=eq." +
      user.id +
      "&order=created_at.desc",
  );
  const active = bookings.filter(
    (b) =>
      [
        "held",
        "payment_pending",
        "paid_awaiting_allocation",
        "allocated",
        "reconciliation_required",
      ].includes(b.status) &&
      !reviews.some((r) => r.booking_id === b.booking_id && ["open", "reviewing"].includes(r.refund_status)),
  );
  return (
    <section className="dc-panel mt-6 grid gap-4 text-sm">
      <h2 className="text-xl font-bold">Cancellations and refunds</h2>
      <p>
        Request an agency review. Your room stays booked until approval. Refund payments are disabled, even
        after approval.
      </p>
      <details>
        <summary className="cursor-pointer font-semibold">How refunds are calculated</summary>
        <ul className="list-disc pl-5 space-y-2 mt-3">
          <li>Within 48 hours of payment with at least 7 days until check-in, the full payment qualifies.</li>
          <li>
            Otherwise, more than 30 days qualifies for 90%, 15–30 days for 75% and 7–14 days for 50%. The
            agency reviews requests with fewer than 7 days remaining individually.
          </li>
          <li>
            After check-in, a change of mind has no refund. Document serious defects, misrepresentation or
            landlord breach for review.
          </li>
          <li>A confirmed landlord or agency failure to provide the room qualifies for a full refund.</li>
        </ul>
      </details>
      {active.length > 0 && (
        <form action={requestReview} className="grid gap-3">
          <label>
            Booking
            <select name="booking" defaultValue={active.some(b => b.booking_id === selectedId) ? selectedId : ""} required className="block w-full rounded border p-2">
              <option value="" disabled>Choose a booking</option>
              {active.map((b) => (
                <option key={b.booking_id} value={b.booking_id}>
                  {b.property_name} · {b.room_code} · {b.session_name} · {b.status} ·{" "}
                  {b.booking_id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reason for cancellation
            <input type="hidden" name="kind" value="cancellation" />
            <select className="block w-full rounded border p-2" name="cause" required>
              <option value="change_of_mind">Change of plans</option>
              <option value="unavailable">Room unavailable</option>
              <option value="defect">Serious defect</option>
              <option value="misrepresentation">Misrepresentation</option>
              <option value="breach">Landlord breach</option>
            </select>
          </label>
          <label>
            Describe what happened and include dates or evidence references
            <textarea
              name="reason"
              required
              minLength={5}
              maxLength={1500}
              className="block w-full rounded border p-2"
            />
          </label>
          <button className="dc-button justify-self-start">Request review</button>
        </form>
      )}
      {!active.length && <p>No bookings are available for a new cancellation request.</p>}
      {reviews.length > 0 && <h3 className="mt-4 text-base font-semibold">Request history</h3>}
      {reviews.map((r) => (
        <p id={"case-" + r.id} key={r.id} className="border-t pt-3">
          <strong>
            {r.created_at.slice(0, 10)} · {r.booking_id.slice(0, 8)} · {r.refund_status.replaceAll("_", " ")}
          </strong>
          <span className="block">{r.reason}</span>
          {r.provisional ? (
            <span className="block">
              Provisional · The agency must confirm your booking check-in date before a refund decision.
            </span>
          ) : (
            (r.check_in || r.confirmed_check_in) && (
              <span className="block">Verified check-in · {r.check_in ?? r.confirmed_check_in}</span>
            )
          )}
          {r.refund_kobo != null && (
            <span className="block">Approved amount ₦{(r.refund_kobo / 100).toFixed(2)}</span>
          )}
          {r.feedback}
        </p>
      ))}
    </section>
  );
}
