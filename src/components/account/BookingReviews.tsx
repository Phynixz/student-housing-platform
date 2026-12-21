import { requestReview } from "@/app/account/bookings/review-actions";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

export default async function BookingReviews({ bookings }: { bookings: StudentExactRoomBooking[] }) {
  if (!bookings.length)
    return <p className="dc-panel mt-6 text-sm">Refund requests are currently unavailable.</p>;
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") return null;
  const reviews = await supabaseSecretRest<
    { id: string; kind: string; status: string; feedback: string | null; booking_id: string }[]
  >(
    "financial_cases?select=id,kind,status,feedback,booking_id&event_key=is.null&student_id=eq." +
      user.id +
      "&order=created_at.desc",
  );
  return (
    <section className="dc-panel mt-6 grid gap-4 text-sm">
      <h2 className="text-xl font-bold">Cancellations and refunds</h2>
      <p>
        Refund requests are currently unavailable. Ask the agency to review a cancellation. Submitting a
        request leaves the room and payment unchanged. The agency will respond here.
      </p>
      <form action={requestReview} className="grid gap-3">
        <label>
          Booking
          <select name="booking" required className="block w-full rounded border p-2">
            {bookings.map((b) => (
              <option key={b.booking_id} value={b.booking_id}>
                {b.property_name} · {b.room_code} · {b.session_name} · {b.status} · {b.booking_id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Request
          <select name="kind" className="ml-2 rounded border p-2">
            <option value="cancellation">Cancellation</option>
            <option value="refund" disabled>
              Refund (unavailable)
            </option>
          </select>
        </label>
        <label>
          Reason
          <textarea
            name="reason"
            required
            minLength={5}
            maxLength={1500}
            className="block w-full rounded border p-2"
          />
        </label>
        <button className="dc-button-outline justify-self-start">Request review</button>
      </form>
      {reviews.map((r) => (
        <p key={r.id} className="border-t pt-3">
          {r.booking_id.slice(0, 8)} · {r.kind} · {r.status} {r.feedback}
        </p>
      ))}
    </section>
  );
}
