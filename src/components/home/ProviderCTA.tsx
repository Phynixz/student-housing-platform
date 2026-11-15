import Image from "next/image";
import Link from "next/link";

const providerImageUrl =
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=80&w=1400";

const providerPoints = [
  "Create and manage property drafts",
  "Set room pricing and availability",
  "Submit listings for platform review",
  "Track verification and publication status",
];

export default function ProviderCTA() {
  return (
    <section className="bg-[var(--landing-sand)] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid overflow-hidden rounded-2xl bg-[var(--landing-navy)] text-white lg:grid-cols-[1.05fr_0.95fr]">
          <div className="p-7 sm:p-10 lg:p-14">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-white/70">
              <span
                aria-hidden="true"
                className="h-px w-8 bg-[var(--landing-orange)]"
              />
              For landlords and agents
            </p>
            <h2 className="mt-5 max-w-2xl font-serif text-4xl leading-[1.05] tracking-[-0.03em] sm:text-5xl">
              Make your property easier to understand.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-white/75">
              Present the rent, rooms, facilities and availability clearly to
              students looking near campus.
            </p>

            <ul className="mt-8 grid gap-x-8 gap-y-3 border-y border-white/15 py-5 sm:grid-cols-2">
              {providerPoints.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-3 text-sm font-semibold"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--landing-orange)]"
                  />
                  {point}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/list-property"
                className="inline-flex items-center gap-3 rounded-lg bg-white px-5 py-3 text-sm font-bold text-[var(--forest)] transition hover:bg-[var(--cream)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                List a property
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/signup?accountType=provider"
                className="text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 transition hover:decoration-white"
              >
                Create a provider account
              </Link>
            </div>
          </div>

          <div className="relative min-h-[280px] lg:min-h-full">
            <Image
              src={providerImageUrl}
              alt="A well-presented student apartment living room"
              fill
              sizes="(min-width: 1024px) 45vw, 100vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[linear-gradient(180deg,rgb(16_42_86_/_15%)_0%,rgb(16_42_86_/_45%)_100%)] lg:bg-[linear-gradient(90deg,rgb(16_42_86_/_85%)_0%,rgb(16_42_86_/_10%)_55%)]"
            />
            <p className="absolute bottom-5 left-5 right-5 max-w-xs border-l-2 border-[var(--landing-orange)] pl-3 text-sm font-semibold text-white lg:bottom-8 lg:left-8">
              One workspace for rooms, fees, availability and review status.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
