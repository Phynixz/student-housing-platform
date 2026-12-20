import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

async function requestReview(form: FormData) {
  "use server";
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") redirect("/login");
  const kind = String(form.get("kind")),
    booking_id = String(form.get("booking")),
    reason = String(form.get("reason") ?? "").trim();
  try {
    if (
      !["cancellation", "refund"].includes(kind) ||
      !/^[a-f0-9-]{36}$/i.test(booking_id) ||
      reason.length < 5 ||
      reason.length > 1500
    )
      throw new Error();
    await supabaseSecretRest("financial_cases", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ student_id: user.id, booking_id, kind, reason }),
    });
  } catch {
    redirect("/account/bookings?error=Check+the+booking,+reason+and+any+open+requests.");
  }
  redirect("/account/bookings?message=Review+requested.+Your+booking+and+payments+are+unchanged.");
}

export default async function BookingReviews({ bookings }: { bookings: StudentExactRoomBooking[] }) {
  if (!bookings.length) return null;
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
        Ask the agency to review your booking. Submitting a request leaves the room and payment unchanged. The
        agency will respond here.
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
            <option value="refund">Refund</option>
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
