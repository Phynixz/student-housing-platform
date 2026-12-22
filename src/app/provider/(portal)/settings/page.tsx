import { redirect } from "next/navigation";
import { Suspense } from "react";

import { updateProviderProfile } from "@/app/provider/settings/actions";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import SectionCard from "@/components/portal/SectionCard";
import StatusPill from "@/components/portal/StatusPill";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { getProviderSettings } from "@/lib/data/provider-settings";
import { providerTypeLabel, verificationStatusMeta } from "@/lib/portal-status";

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

  const verification = verificationStatusMeta(provider.verification_status);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Settings & verification"
        description="Manage the contact information used by De Crown Agency. The agency handles account verification and payouts."
      />

      {query.message ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--portal-green)]/25 bg-[var(--portal-green-soft)] px-4 py-3 text-sm font-medium text-[var(--portal-green)]"
        >
          {query.message}
        </div>
      ) : null}

      {query.error ? (
        <div
          role="alert"
          className="rounded-xl border-l-4 border-[var(--portal-red)] bg-[var(--portal-red-soft)] px-4 py-3 text-sm font-medium text-[var(--portal-red)]"
        >
          {query.error}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard
          title="Contact details"
          description="Stored on your profile. Your sign-in email is managed through your authentication account."
        >
          <form
            action={updateProviderProfile}
            className="grid gap-4 sm:grid-cols-2"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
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
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2.5 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
                Landlord contact number (required)
              </span>
              <input
                name="phone"
                required
                aria-describedby="contact-phone-help"
                type="tel"
                autoComplete="tel"
                defaultValue={profile?.phone ?? ""}
                placeholder="+234 801 234 5678"
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2.5 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)]"
              />
              <span id="contact-phone-help" className="mt-2 block text-xs leading-5 text-[var(--portal-muted)]">
                Required for listing review. Use a Nigerian number such as 08012345678 or include the country code, e.g. +2348012345678. The number is unverified.
              </span>
            </label>

            <div className="pt-1 sm:col-span-2">
              <ActionSubmitButton
                pendingText="Saving…"
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--portal-navy)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
              >
                Save contact details
              </ActionSubmitButton>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Verification & payouts"
          description="Reviewed and configured by the De Crown Cottage team."
        >
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-3.5">
              <dt className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
                Sign-in email
              </dt>
              <dd className="mt-1.5 truncate text-sm font-semibold text-[var(--portal-navy)]">
                {user.email ?? "Not provided"}
              </dd>
            </div>

            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-3.5">
              <dt className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
                Provider type
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-[var(--portal-navy)]">
                {providerTypeLabel(provider.provider_type)}
              </dd>
            </div>

            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-3.5">
              <dt className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
                Verification status
              </dt>
              <dd className="mt-2">
                <StatusPill label={verification.label} tone={verification.tone} />
              </dd>
            </div>

            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-3.5">
              <dt className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
                Public provider name
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-[var(--portal-navy)]">
                {provider.display_name ?? "Not set"}
              </dd>
            </div>

            <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-3.5 sm:col-span-2">
              <dt className="font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
                Payment account
              </dt>
              <dd className="mt-1.5 font-mono text-sm font-semibold text-[var(--portal-navy)]">
                {paymentAccount
                  ? `${paymentAccount.subaccount_code} · ${paymentAccount.status}`
                  : "Not configured yet"}
              </dd>
              <dd className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                {paymentAccount
                  ? "Checkout is in test mode. Simulated payments do not transfer funds. See Reports for verified collections and recorded settlements."
                  : "Contact the agency to set up your payment account before students can pay online."}
              </dd>
            </div>
          </dl>
        </SectionCard>
      </div>
    </div>
  );
}

export default function ProviderSettingsPage(props: ProviderSettingsPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <ProviderSettingsContent {...props} />
    </Suspense>
  );
}
