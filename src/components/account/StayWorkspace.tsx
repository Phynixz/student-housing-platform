import { requestChange } from "@/app/portal-actions";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import AgencyDocuments from "@/components/AgencyDocuments";
import type { StudentExactRoomBooking } from "@/lib/data/room-bookings";

export default async function StayWorkspace({ bookings }: { bookings: StudentExactRoomBooking[] }) {
  const { user, profile } = await getCurrentAccount();
  const confirmed = bookings.filter((b) => b.status === "allocated" && b.allocation_id);
  if (!user || profile?.role !== "student" || !confirmed.length) return null;
  const requests = await supabaseSecretRest<
    { id: string; booking_id: string; kind: string; status: string; feedback: string | null }[]
  >(
    "portal_requests?select=id,booking_id,kind,status,feedback&requester=eq." +
      user.id +
      "&booking_id=not.is.null&order=created_at.desc",
  );
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="dc-panel mt-6 grid gap-4">
      <h2 className="text-xl font-bold">Confirmed stays</h2>
      {confirmed.map((b) => (
        <article key={b.booking_id} className="grid gap-3 rounded border p-4 text-sm">
          <h3 className="font-bold">
            {b.property_name} · {b.room_code} · {b.session_name}
          </h3>
          <p>
            {b.session_starts_on} to {b.session_ends_on} (exclusive)
          </p>
          <AgencyDocuments booking={b.booking_id} />
          {requests
            .filter((r) => r.booking_id === b.booking_id)
            .map((r) => (
              <p key={r.id}>
                {r.kind} · {r.status} · {r.feedback}
              </p>
            ))}
          {today < b.session_ends_on && (
            <form action={requestChange} className="grid gap-2">
              <input type="hidden" name="id" value={b.booking_id} />
              <label>
                Ask the agency
                <select name="kind" className="ml-2 rounded border p-2">
                  <option value="renewal">Renew for next session</option>
                  {today >= b.session_starts_on && (
                    <option value="transfer">Transfer during this session</option>
                  )}
                </select>
              </label>
              <label>
                Reason and preferred room or session
                <textarea
                  name="details"
                  required
                  minLength={5}
                  maxLength={1500}
                  className="block w-full rounded border p-2"
                />
              </label>
              <p>This request does not reserve a new room or release your current one.</p>
              <button className="dc-button-outline justify-self-start">Submit request</button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
