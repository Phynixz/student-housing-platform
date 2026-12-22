import PersonalInbox from "./PersonalInbox";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { getCurrentAccount } from "@/lib/data/account";
import { requestMaintenance } from "@/app/support/actions";

export default async function AccountUpdates() {
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile) return null;
  const student = profile.role === "student";
  const stays = await supabaseSecretRest<{ id: string; property: string; room_code: string }[]>(
    "maintenance_stays?select=id,property,room_code&" +
      (student ? "student_user" : "provider_user") +
      "=eq." +
      user.id,
  ).catch(() => null);
  const jobs = stays?.length
    ? await supabaseSecretRest<{ id: string; booking_id: string; status: string; progress: string | null }[]>(
        "maintenance_requests?select=id,booking_id,status,progress&booking_id=in.(" +
          stays.map((s) => s.id).join(",") +
          ")&order=created_at.desc",
      )
    : [];
  if (student && !stays?.length) return stays ? null : <p role="status">Maintenance requests are temporarily unavailable.</p>;
  return (
    <section className="my-5 grid gap-3 rounded-lg border bg-white p-5 text-sm">
      {student ? <h2 className="text-xl font-semibold">Maintenance</h2> : <PersonalInbox student={student} preview />}
      {stays?.map((stay) => (
        <div key={stay.id}>
          <h3 className="font-bold">
            Maintenance · {stay.property} / {stay.room_code}
          </h3>
          {jobs
            .filter((job) => job.booking_id === stay.id)
            .map((job) => (
              <p key={job.id}>
                {job.status.replaceAll("_", " ")} · {job.progress || "Awaiting agency assessment"}
              </p>
            ))}
          {student && (
            <form className="mt-3 grid gap-2" action={requestMaintenance}>
              <input type="hidden" name="id" value={stay.id} />
              <label>
                Report a maintenance issue
                <textarea
                  required
                  minLength={5}
                  maxLength={1500}
                  className="block w-full rounded border p-2"
                  name="issue"
                />
              </label>
              <button className="justify-self-start rounded bg-[var(--forest)] px-3 py-2 text-white">
                Report issue
              </button>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
