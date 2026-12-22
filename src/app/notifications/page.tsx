import StudentWorkspace from "@/components/account/StudentWorkspace";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import PersonalInbox from "@/components/PersonalInbox";
type Props = { searchParams: Promise<{ filter?: string; before?: string }> };
async function Inbox({ searchParams }: Props) {
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile) redirect("/login?next=/notifications");
  const student = profile.role === "student";
  const { filter, before } = await searchParams;
  if (student) {
    return (
      <StudentWorkspace active="notifications" name={profile.full_name?.trim() || user.user_metadata?.full_name || "Student"}>
        <div className="dc-panel">
          <PersonalInbox student filter={filter === "read" || filter === "unread" ? filter : "all"} before={before} />
        </div>
      </StudentWorkspace>
    );
  }
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link className="underline text-sm" href={student ? "/account" : "/provider"}>
        ← Back to dashboard
      </Link>
      <h1 className="my-5 text-3xl font-bold">Notifications</h1>
      <div className="rounded-2xl border bg-white p-5">
        <PersonalInbox
          student={student}
          filter={filter === "read" || filter === "unread" ? filter : "all"}
          before={before}
        />
      </div>
    </main>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<p role="status">Loading notifications…</p>}>
      <Inbox {...props} />
    </Suspense>
  );
}
