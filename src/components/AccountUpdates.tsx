import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { getCurrentAccount } from "@/lib/data/account";
import { requestMaintenance } from "@/app/support/actions";

export default async function AccountUpdates() {
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile) return null;
  const student = profile.role === "student";
  const notices = await supabaseAuthenticatedRest<{ id: number; message: string; created_at: string }[]>(
    "account_notifications?select=id,message,created_at&order=id.desc&limit=100",
  ).catch(() => null);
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
  if (!notices?.length && !stays?.length) return null;
  return (
    <section className="my-5 grid gap-3 rounded-lg border bg-white p-5 text-sm">
      {notices?.length ? (
        <>
          <h2 className="font-bold">Notifications</h2>
          {notices.slice(0,5).map((n) => (
            <p key={n.id}>
              {n.created_at.slice(0, 10)} · {n.message}
            </p>
          ))}
          {notices.length>5 && <details><summary className="cursor-pointer font-semibold">Earlier notifications</summary>{notices.slice(5).map(n=><p className="mt-2" key={n.id}>{n.created_at.slice(0,10)} · {n.message}</p>)}</details>}
        </>
      ) : null}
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
