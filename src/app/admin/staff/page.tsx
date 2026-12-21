import Link from "next/link";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { manageStaff } from "./actions";

type Props = { searchParams: Promise<{ message?: string; error?: string }> };
type Person = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  must_reset: boolean;
  session_version: string;
};
const input = "block mt-1 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-base";
function Role({ role = "support" }: { role?: string }) {
  return (
    <label>
      Role
      <select name="role" defaultValue={role} className={input}>
        <option value="support">Support</option>
        <option value="manager">Manager</option>
        <option value="finance">Finance</option>
        <option value="owner">Owner</option>
      </select>
    </label>
  );
}
function Reason() {
  return (
    <label>
      Reason for access change
      <input type="text" className={input} required minLength={5} maxLength={500} name="reason" />
    </label>
  );
}
function Temporary() {
  return (
    <label>
      Temporary password
      <input
        className={input}
        required
        name="temporary"
        type="password"
        autoComplete="new-password"
        minLength={16}
        maxLength={128}
        placeholder="16 to 128 characters"
      />
    </label>
  );
}

async function Staff({ searchParams }: Props) {
  const owner = await requireAdmin("/admin/staff");
  const { message, error } = await searchParams;
  const accounts = await supabaseSecretRest<Person[]>(
    "agency_staff?select=id,email,full_name,role,status,must_reset,session_version&order=full_name,email",
  );
  return (
    <div className="admin-page">
      <AdminPageHeading title="Staff access">
        Only owners can manage staff. Changing a role, resetting a password or disabling access ends existing
        sessions.
      </AdminPageHeading>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
          {message}
        </p>
      )}
      <section className="admin-section">
        <h2>Add staff</h2>
        <p className="admin-section-description">
          Each person needs a separate account. Never share a login. Send the temporary password privately.
          Staff must{" "}
          <Link className="underline" href="/admin/sign-in?setup=1">
            set a new password
          </Link>{" "}
          before signing in. No email is sent.
        </p>
        <form
          action={manageStaff}
          className="mt-4 grid items-end gap-4 text-sm md:grid-cols-2 xl:grid-cols-4"
        >
          <label>
            Full name
            <input className={input} name="name" required maxLength={120} autoComplete="off" />
          </label>
          <label>
            Staff email
            <input className={input} name="email" type="email" required maxLength={254} autoComplete="off" />
          </label>
          <Role />
          <Reason />
          <Temporary />
          <button name="operation" value="invite" className="admin-row-action justify-self-start">
            Create account
          </button>
        </form>
      </section>
      <section className="admin-section">
        <h2>Staff accounts ({accounts.length})</h2>
        <ul className="divide-y divide-[var(--border)]">
          {accounts.map((person) => {
            const enabled = person.status === "active";
            const self = person.email === owner.email;
            const version = <input type="hidden" name="version" value={person.session_version} />;
            return (
              <li key={person.id} className="py-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 break-words">
                    <strong className="text-base">
                      {person.full_name}
                      {self ? " (you)" : ""}
                    </strong>
                    <p>{person.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="capitalize">{person.role}</span>
                    <span className="rounded-full bg-[var(--paper)] px-3 py-1">
                      {!enabled ? "Disabled" : person.must_reset ? "Setup required" : "Active"}
                    </span>
                    <Link href={"/admin/activity?record=" + person.id} className="underline">
                      History
                    </Link>
                  </div>
                </div>
                {!self && (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-semibold text-[var(--forest)]">
                      Manage access
                    </summary>
                    <div className="mt-4 flex flex-wrap items-end gap-5">
                      <form action={manageStaff} className="flex flex-wrap items-end gap-2">
                        {version}
                        <Reason />
                        <Role role={person.role} />
                        <button className="admin-row-action" name="operation" value="role">
                          Change role
                        </button>
                      </form>
                      <form action={manageStaff} className="flex flex-wrap items-end gap-2">
                        {version}
                        <Reason />
                        <Temporary />
                        <button className="admin-row-action" name="operation" value="reset">
                          Require reset
                        </button>
                      </form>
                      <form action={manageStaff}>
                        {version}
                        <Reason />
                        <button
                          className="admin-row-action"
                          name="operation"
                          value={enabled ? "disable" : "enable"}
                        >
                          {enabled ? "Disable access" : "Restore access"}
                        </button>
                      </form>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
export default function StaffPage(props: Props) {
  return (
    <AdminWorkspaceNav current="staff">
      <Staff {...props} />
    </AdminWorkspaceNav>
  );
}
