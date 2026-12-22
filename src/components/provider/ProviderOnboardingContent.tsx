import Link from "next/link";
import { redirect } from "next/navigation";

import { createLandlordProfile } from "@/app/provider/onboarding/actions";
import { getCurrentProvider } from "@/lib/data/providers";
import { canStartProviderOnboarding, safeNextPath } from "@/lib/supabase/auth-shared";

interface ProviderOnboardingContentProps {
  searchParams: Promise<{
    error?: string;
    next?: string;
  }>;
}

export default async function ProviderOnboardingContent({
  searchParams,
}: ProviderOnboardingContentProps) {
  const [{ user, profile, provider }, params] = await Promise.all([
    getCurrentProvider(),
    searchParams,
  ]);

  const contactNumber = profile?.phone ?? "";
  const suggestedDisplayName = user?.user_metadata?.full_name ?? "";
  const nextPath = params.next ? safeNextPath(params.next) : "/list-property";

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/provider/onboarding?next=${nextPath}`)}`);
  }

  if (!canStartProviderOnboarding(user, profile?.role)) {
    redirect("/list-property");
  }

  if (provider) {
    if (!["landlord", "property_manager"].includes(provider.provider_type)) {
      redirect("/");
    }

    return (
      <div className="mx-auto max-w-3xl px-5 py-14 lg:px-8 lg:py-20">
        <div className="rounded-lg border border-[var(--border)] bg-white p-8">
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            Landlord account
          </p>
          <h1 className="mt-3 text-3xl font-bold text-[var(--forest)]">
            Your landlord profile is ready.
          </h1>
          <p className="mt-4 leading-7 text-[var(--muted)]">
            Verification status:{" "}
            <span className="font-semibold text-[var(--forest)]">
              {provider.verification_status}
            </span>
          </p>
          <Link
            href={nextPath}
            className="mt-6 inline-flex rounded-md bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
          >
            Continue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] lg:gap-10 lg:px-8 lg:py-14">
      <div>
        <p className="text-sm font-bold uppercase tracking-wider text-[var(--emerald)]">
          Landlord setup
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--forest)] sm:text-4xl font-serif">
          Set up your landlord profile.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-[var(--muted)]">
          Use this account to submit a residence, track agency reviews and see confirmed occupants.
        </p>


      </div>

      <section className="rounded-lg border border-[var(--border)] bg-white p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Profile details
        </p>
        <h2 className="mt-2 text-2xl font-bold text-[var(--forest)]">
          Landlord contact
        </h2>

        {params.error ? (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {params.error}
          </div>
        ) : null}

        <form action={createLandlordProfile} className="mt-6 space-y-5">
          <input type="hidden" name="next" value={nextPath} />

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Landlord or business name
            </span>
            <input
              required
              name="displayName"
              type="text"
              minLength={2}
              maxLength={120}
              defaultValue={suggestedDisplayName}
              placeholder="Your full name or property business"
              className="w-full rounded-md border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Contact phone number</span>
            <input type="tel" name="phone" autoComplete="tel" required maxLength={40}
              placeholder="0801 234 5678" defaultValue={contactNumber}
              className="w-full rounded-md border border-[var(--control-border)] px-4 py-3" />
            <span className="mt-2 block text-sm text-[var(--muted)]">
              Use a Nigerian number or include your country code. Agency staff use this number for listing enquiries.
            </span>
          </label>

          <div className="rounded-lg bg-[var(--cream)] p-4 text-sm leading-6 text-[var(--muted)]">
            Your landlord profile begins as <strong>unverified</strong>.
            Verification is a separate review; setting up your workspace does
            not grant a verified badge.
          </div>

          <button className="w-full rounded-md bg-[var(--forest)] px-5 py-3 font-semibold text-white transition hover:bg-[var(--emerald)]">
            Continue to my landlord workspace
          </button>
        </form>
      </section>
    </div>
  );
}
