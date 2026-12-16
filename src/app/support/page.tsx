import Link from "next/link";
import { Suspense } from "react";

import { submitSupportRequest } from "@/app/support/actions";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import { getCurrentAccount } from "@/lib/data/account";
import { getStudentSupportRequests } from "@/lib/data/student-support";
import { SUPPORT_EMAIL } from "@/lib/support";

interface SupportPageProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
}

const categories = [
  ["account", "My account"],
  ["property", "A property listing"],
  ["inspection", "An inspection request"],
  ["payment", "A payment"],
  ["privacy", "Privacy or personal data"],
  ["other", "Something else"],
];

const categoryLabels: Record<string, string> = Object.fromEntries(
  categories,
);

function receivedDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

async function SupportContent({ searchParams }: SupportPageProps) {
  const [{ user }, params] = await Promise.all([
    getCurrentAccount(),
    searchParams,
  ]);
  const ticketHistory = user
    ? await getStudentSupportRequests(user.id)
    : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-16">
      <header className="border-b border-[var(--border)] pb-6">
        <p className="text-sm font-bold uppercase tracking-wider text-[var(--emerald)]">
          Support desk
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--forest)] sm:text-4xl">
          De Crown Cottage Support
        </h1>
        <p className="mt-3 max-w-3xl leading-7 text-[var(--muted)]">
          Reach the support team about your account, a property listing, an
          inspection or a payment. Don’t send passwords, verification codes or
          payment card details.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
        <section className="lg:col-span-7 border-t-2 border-[#102a56] bg-white p-5 sm:p-7">
          <h2 className="text-2xl font-bold text-[var(--forest)]">
            Send a support request
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            {user?.email
              ? `We’ll reply to ${user.email}.`
              : "Sign in to send a request through the platform. You can email us without an account."}
          </p>

          {params.error ? (
            <p
              role="alert"
              className="mt-5 border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {params.error}
            </p>
          ) : null}
          {params.message ? (
            <p
              role="status"
              className="mt-5 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
            >
              {params.message}
            </p>
          ) : null}

          {user ? (
            <form action={submitSupportRequest} className="mt-6 space-y-5">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Topic
                </span>
                <select
                  required
                  name="category"
                  defaultValue=""
                  className="w-full border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                >
                  <option value="" disabled>
                    Choose a topic
                  </option>
                  {categories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Subject
                </span>
                <input
                  required
                  minLength={5}
                  maxLength={120}
                  name="subject"
                  className="w-full border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  How can we help?
                </span>
                <textarea
                  required
                  minLength={20}
                  maxLength={2000}
                  rows={6}
                  name="message"
                  className="w-full resize-y border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
                />
                <span className="mt-1.5 block text-xs text-[var(--muted)]">
                  Use 20 to 2,000 characters. Never include a password, sign-in
                  code or card number.
                </span>
              </label>

              <button
                type="submit"
                className="w-full bg-[var(--forest)] px-5 py-3 font-semibold text-white transition hover:bg-[var(--emerald)]"
              >
                Send support request
              </button>
              <p className="text-xs leading-5 text-[var(--muted)]">
                Your request is visible only to you and authorized support
                administrators.
              </p>
            </form>
          ) : (
            <Link
              href="/login?next=%2Fsupport"
              className="mt-6 inline-flex min-h-11 items-center bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)]"
            >
              Sign in to contact support
            </Link>
          )}
        </section>

        <aside className="space-y-5 lg:col-span-5">
          <section className="border border-[var(--border)] bg-white p-5">
            <h2 className="text-lg font-bold text-[var(--forest)]">
              Your recent tickets
            </h2>
            {!user ? (
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Sign in to view requests linked to your account.
              </p>
            ) : ticketHistory?.status === "unavailable" ? (
              <p role="status" className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Ticket history is temporarily unavailable. You can still contact
                support by email.
              </p>
            ) : ticketHistory?.requests.length === 0 ? (
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                No support requests are linked to your account yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[var(--border)]">
                {ticketHistory?.requests.map((request) => (
                  <article key={request.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                          {categoryLabels[request.category] ?? request.category}
                        </p>
                        <h3 className="mt-1 text-sm font-semibold text-[var(--forest)]">
                          {request.subject}
                        </h3>
                      </div>
                      <span className="shrink-0 border border-[var(--border)] px-2 py-1 text-xs capitalize text-[var(--muted)]">
                        {request.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                      {request.message}
                    </p>
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Received {receivedDate(request.created_at)}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="border border-[var(--border)] bg-[var(--cream)] p-5">
            <h2 className="text-base font-bold text-[var(--forest)]">
              Need a quick answer?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              Read how room selection, inspections and payments work.
            </p>
            <Link
              href="/faq"
              className="mt-4 inline-flex min-h-10 items-center border border-[var(--forest)] px-4 text-sm font-semibold text-[var(--forest)] hover:bg-white"
            >
              View FAQs
            </Link>
          </section>

          <p className="text-sm text-[var(--muted)]">
            Prefer email?{" "}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-semibold text-[var(--forest)] underline decoration-[var(--gold)] underline-offset-4"
            >
              Contact support
            </a>
          </p>
        </aside>
      </div>
    </div>
  );
}

export default function SupportPage({ searchParams }: SupportPageProps) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <main className="flex-1 bg-[var(--paper)]">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl animate-pulse px-5 py-16 lg:px-8">
              <div className="h-12 max-w-lg rounded-xl bg-[var(--cream)]" />
              <div className="mt-8 h-80 rounded-3xl bg-white" />
            </div>
          }
        >
          <SupportContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
