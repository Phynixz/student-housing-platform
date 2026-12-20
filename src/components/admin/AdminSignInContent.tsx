import Link from "next/link";
import { redirect } from "next/navigation";
import { adminSignIn } from "@/app/admin/sign-in/actions";
import PasswordField from "@/components/auth/PasswordField";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { getAdminSession } from "@/lib/admin/admin-session";
import { safeAdminNextPath } from "@/lib/supabase/auth-shared";

interface AdminSignInContentProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
    next?: string;
    setup?: string;
  }>;
}

export default async function AdminSignInContent({ searchParams }: AdminSignInContentProps) {
  const params = await searchParams;
  const setup = params.setup === "1";
  const nextPath = safeAdminNextPath(params.next);
  if (!params.error && (await getAdminSession())) redirect(nextPath);

  return (
    <main className="admin-entry">
      <section className="admin-card admin-entry-grid">
        <div className="admin-entry-brand">
          <Link href="/">
            De Crown Cottage <span aria-hidden="true">{"\u2197"}</span>
          </Link>
          <div>
            <h1 className="admin-entry-title">Agency administration</h1>
            <p className="mt-3 max-w-xs text-sm leading-6 text-white/80">
              Manage listing reviews, academic sessions, physical rooms and support.
            </p>
          </div>
        </div>
        <div className="admin-entry-form">
          <div className="mx-auto w-full max-w-md">
            <h2 className="text-2xl font-semibold tracking-tight">
              {setup ? "Set your staff password" : "Admin sign in"}
            </h2>
            <p className="mt-2 text-sm text-[var(--muted)]">Use your agency administrator credentials.</p>

            {params.error ? (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium leading-6 text-red-800"
              >
                {params.error}
              </div>
            ) : null}

            {params.message ? (
              <div
                role="status"
                className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium leading-6 text-emerald-900"
              >
                {params.message}
              </div>
            ) : null}

            <form action={adminSignIn} className="mt-6 space-y-4">
              <input type="hidden" name="next" value={nextPath} />
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Admin email
                </span>
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="username"
                  inputMode="email"
                  spellCheck={false}
                  className="auth-input"
                />
              </label>

              <PasswordField
                name="password"
                label={setup ? "Temporary password" : "Admin password"}
                autoComplete="current-password"
                backgroundClassName="bg-white"
              />

              {setup && (
                <PasswordField
                  name="replacement"
                  label="New password (16 to 128 characters)"
                  autoComplete="new-password"
                  backgroundClassName="bg-white"
                />
              )}
              <ActionSubmitButton
                pendingText="Signing you in…"
                className="min-h-11 w-full rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--emerald)]"
              >
                {setup ? "Set password" : "Sign in"}
              </ActionSubmitButton>
            </form>
            <Link
              href={setup ? "/admin/sign-in" : "/admin/sign-in?setup=1"}
              className="mt-4 block text-sm font-semibold underline"
            >
              {setup ? "Back to sign in" : "Use a temporary password"}
            </Link>

            <p className="mt-6 border-t border-[var(--border)] pt-5 text-xs leading-5 text-[var(--muted)]">
              <Link href="/login" className="font-semibold text-[var(--emerald)] hover:underline">
                Student and landlord sign in
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
