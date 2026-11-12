import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { updateProviderProfile } from "@/app/provider/settings/actions";
import SiteFooter from "@/components/layout/SiteFooter";
import SiteHeader from "@/components/layout/SiteHeader";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { getProviderSettings } from "@/lib/data/provider-settings";

interface ProviderSettingsPageProps {
  searchParams: Promise<{
    message?: string;
    error?: string;
  }>;
}

async function ProviderSettingsContent({
  searchParams,
}: ProviderSettingsPageProps) {
  const [{ user, profile, provider, paymentAccount }, query] = await Promise.all([
    getProviderSettings(),
    searchParams,
  ]);

  if (!user) {
    redirect("/login?next=/provider/settings");
  }

  if (!provider) {
    redirect("/provider/onboarding?next=/provider/settings");
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-12 lg:px-8 lg:py-16">
      <Link
        href="/list-property"
        className="text-sm font-semibold text-[var(--emerald)]"
      >
        ← Back to provider workspace
      </Link>

      <div className="mt-6">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Provider settings
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--forest)]">
          Account and payout details
        </h1>
        <p className="mt-4 max-w-2xl leading-7 text-[var(--muted)]">
          Keep the contact details students and the platform use to reach you up
          to date. Business verification and payout configuration are reviewed
          by the Student Housing team.
        </p>
      </div>

      {query.message ? (
        <div
          role="status"
          className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {query.message}
        </div>
      ) : null}

      {query.error ? (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {query.error}
        </div>
      ) : null}

      <section className="mt-8 rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <h2 className="text-xl font-bold text-[var(--forest)]">
          Contact details
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          These details are stored on your profile. Your sign-in email address is
          managed through your authentication account.
        </p>

        <form
          action={updateProviderProfile}
          className="mt-6 grid gap-4 md:grid-cols-2"
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              Contact name
            </span>
            <input
              required
              minLength={2}
              maxLength={100}
              name="fullName"
              autoComplete="name"
              defaultValue={
                profile?.full_name ?? user.user_metadata?.full_name ?? ""
              }
              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              Phone number
            </span>
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              defaultValue={profile?.phone ?? ""}
              placeholder="e.g. 08012345678"
              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
            />
          </label>

          <div className="md:col-span-2">
            <ActionSubmitButton
              pendingText="Saving…"
              className="rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--emerald)]"
            >
              Save contact details
            </ActionSubmitButton>
          </div>
        </form>
      </section>

      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <h2 className="text-xl font-bold text-[var(--forest)]">
          Verification and payouts
        </h2>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
            <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Sign-in email
            </dt>
            <dd className="mt-2 font-semibold text-[var(--forest)]">
              {user.email ?? "Not provided"}
            </dd>
          </div>

          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
            <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Provider type
            </dt>
            <dd className="mt-2 font-semibold capitalize text-[var(--forest)]">
              {provider.provider_type.replaceAll("_", " ")}
            </dd>
          </div>

          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
            <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Verification status
            </dt>
            <dd className="mt-2 font-semibold capitalize text-[var(--forest)]">
              {provider.verification_status}
            </dd>
            <dd className="mt-1 text-xs leading-5 text-[var(--muted)]">
              Managed by the Student Housing review team.
            </dd>
          </div>

          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
            <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Public provider name
            </dt>
            <dd className="mt-2 font-semibold text-[var(--forest)]">
              {provider.display_name ?? "Not set"}
            </dd>
            <dd className="mt-1 text-xs leading-5 text-[var(--muted)]">
              Public business names are changed by the platform team.
            </dd>
          </div>

          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4 sm:col-span-2">
            <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Paystack payout account
            </dt>
            <dd className="mt-2 font-semibold text-[var(--forest)]">
              {paymentAccount
                ? `${paymentAccount.subaccount_code} · ${paymentAccount.status}`
                : "Not configured yet"}
            </dd>
            <dd className="mt-1 text-xs leading-5 text-[var(--muted)]">
              {paymentAccount
                ? "Student payments settle to this subaccount after verification."
                : "An admin must configure your Paystack subaccount before students can pay online."}
            </dd>
          </div>
        </dl>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/list-property"
          className="rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
        >
          Back to workspace
        </Link>
      </div>
    </div>
  );
}

export default function ProviderSettingsPage(props: ProviderSettingsPageProps) {
  return (
    <>
      <SiteHeader />
      <main className="min-h-[70vh] bg-[var(--paper)]">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl px-5 py-16 lg:px-8">
              <div className="h-12 max-w-xl animate-pulse rounded-2xl bg-[var(--cream)]" />
              <div className="mt-8 h-72 animate-pulse rounded-3xl bg-white" />
            </div>
          }
        >
          <ProviderSettingsContent {...props} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
