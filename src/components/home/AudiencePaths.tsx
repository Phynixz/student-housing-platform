import Image from "next/image";
import Link from "next/link";

const studentImageUrl =
  "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=80&w=1400";

const providerPoints = [
  "Create and manage property drafts",
  "Set room pricing and availability",
  "Submit listings for platform review",
  "Track verification and publication status",
];

export default function AudiencePaths() {
  return (
    <section className="bg-[var(--paper)] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--landing-orange)]">
              Start here
            </p>
            <h2 className="mt-4 max-w-xl font-serif text-4xl leading-[1.05] tracking-[-0.03em] text-[var(--forest)] sm:text-5xl">
              Two ways in.
              <br />
              One clearer market.
            </h2>
          </div>
          <p className="max-w-xl leading-7 text-[var(--muted)] lg:justify-self-end">
            Built for the people finding a home and the people who provide one.
            Browse first, compare what matters, and choose your next step when
            you are ready.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="relative flex min-h-[440px] flex-col justify-end overflow-hidden rounded-2xl bg-[var(--landing-navy)] p-7 text-white sm:p-10">
            <Image
              src={studentImageUrl}
              alt="A bright student apartment with a desk, plants and a sofa"
              fill
              sizes="(min-width: 1024px) 55vw, 100vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[linear-gradient(180deg,rgb(16_42_86_/_10%)_0%,rgb(16_42_86_/_55%)_55%,rgb(16_42_86_/_92%)_100%)]"
            />

            <div className="relative">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--landing-sky)]">
                For students
              </p>
              <h3 className="mt-5 max-w-lg font-serif text-3xl leading-[1.05] tracking-[-0.02em] sm:text-4xl">
                Find a room that fits the way you live.
              </h3>
              <p className="mt-4 max-w-lg text-sm leading-6 text-white/75 sm:text-base">
                Compare rent, required fees, room details and availability
                before you spend time or money on a viewing.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-3 rounded-lg bg-[var(--landing-orange)] px-5 py-3 text-sm font-bold text-white transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Explore homes
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  href="/signup?accountType=student"
                  className="text-sm font-semibold text-white/80 underline decoration-white/40 underline-offset-4 transition hover:text-white"
                >
                  Create a student account
                </Link>
              </div>
            </div>
          </article>

          <article className="flex min-h-[440px] flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--landing-sand)] p-7 sm:p-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--emerald)]">
                For property providers
              </p>
              <h3 className="mt-5 max-w-md font-serif text-3xl leading-[1.05] tracking-[-0.02em] text-[var(--forest)] sm:text-4xl">
                Put the right details in front of students.
              </h3>
              <p className="mt-4 max-w-md text-sm leading-6 text-[var(--muted)] sm:text-base">
                Present rent, room types, fees and availability clearly, then
                manage every listing from one workspace.
              </p>

              <ul className="mt-6 divide-y divide-[var(--forest)]/10 border-y border-[var(--forest)]/10">
                {providerPoints.map((point) => (
                  <li
                    key={point}
                    className="flex items-center gap-3 py-3 text-sm font-semibold text-[var(--forest)]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--landing-orange)]"
                    />
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/list-property"
                className="inline-flex items-center gap-3 rounded-lg bg-[var(--landing-navy)] px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-navy)]"
              >
                List a property
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/signup?accountType=provider"
                className="text-sm font-semibold text-[var(--forest)] underline decoration-[var(--forest)]/25 underline-offset-4 transition hover:decoration-[var(--forest)]"
              >
                Create a provider account
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
