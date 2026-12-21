import Link from "next/link";
import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { personalLink, type Notice } from "@/lib/notification-links";

async function mark(form: FormData) {
  "use server";
  const { user, profile } = await getCurrentAccount();
  const id = String(form.get("id"));
  if (!user || !profile || !/^\d+$/.test(id)) return;
  await supabaseAuthenticatedRest("rpc/read_account_notice", {
    method: "POST",
    body: JSON.stringify({ p_id: id, p_read: form.get("state") === "read" }),
  });
  revalidatePath("/notifications");
  revalidatePath(profile.role === "student" ? "/account" : "/provider");
}
export default async function PersonalInbox({
  student,
  preview = false,
  filter = "all",
  before,
}: {
  student: boolean;
  preview?: boolean;
  filter?: string;
  before?: string;
}) {
  const size = preview ? 4 : 25;
  const query = new URLSearchParams({
    select: "id,topic,record_id,property_id,message,created_at,read_at",
    order: "id.desc",
    limit: String(size + 1),
  });
  if (before && /^\d+$/.test(before)) query.set("id", "lt." + before);
  if (filter === "read" || filter === "unread")
    query.set("read_at", filter === "read" ? "not.is.null" : "is.null");
  const notices = await supabaseAuthenticatedRest<Notice[]>("account_notifications?" + query).catch(
    () => null,
  );
  return (
    <section className="min-w-0 text-sm" aria-label="Notifications">
      <div className="flex flex-wrap justify-between items-center gap-2">
        {preview ? (
          <>
            <h2 className="font-bold">Notifications</h2>
            <Link href="/notifications" className="underline py-2">
              View inbox →
            </Link>
          </>
        ) : (
          <nav className="flex gap-2">
            {["all", "unread", "read"].map((mode) => (
              <Link
                key={mode}
                className={
                  "rounded-lg border px-4 py-2 capitalize " +
                  (mode === filter ? "bg-slate-900 text-white" : "")
                }
                href={"/notifications?filter=" + mode}
                aria-current={mode === filter ? "page" : undefined}
              >
                {mode}
              </Link>
            ))}
          </nav>
        )}
      </div>
      {!notices ? (
        <p role="status">Notifications are temporarily unavailable.</p>
      ) : !notices.length ? (
        <p className="py-3 text-slate-600">No notifications here.</p>
      ) : (
        <ul className="mt-2 divide-y">
          {notices.slice(0, size).map((n) => {
            const href = personalLink(n, student);
            return (
              <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-60 break-words">
                  <div className="mb-1 flex items-center gap-2 text-xs text-slate-600">
                    {!n.read_at && <strong className="text-emerald-800">Unread</strong>}
                    <time dateTime={n.created_at}>
                      {new Date(n.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
                    </time>
                  </div>
                  {href ? (
                    <Link prefetch={false} className="underline underline-offset-4" href={href}>
                      {n.message}
                    </Link>
                  ) : (
                    n.message
                  )}
                </div>
                <form action={mark}>
                  <input type="hidden" name="id" value={n.id} />
                  <button
                    className="min-h-10 rounded-lg border px-3 font-semibold text-xs"
                    name="state"
                    value={n.read_at ? "unread" : "read"}
                  >
                    {n.read_at ? "Mark unread" : "Mark read"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      {!preview && notices && notices.length > size && (
        <Link
          className="underline"
          href={"/notifications?filter=" + filter + "&before=" + notices[size - 1].id}
        >
          Older notifications →
        </Link>
      )}
    </section>
  );
}
