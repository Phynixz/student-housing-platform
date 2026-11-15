import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import { getPublishedProperties } from "@/lib/data/public-properties";
import { getUniversities, type University } from "@/lib/data/universities";

const heroImageUrl = "/images/hero-student-home.jpg";

async function HeroUniversitySelect() {
  let universities: University[] = [];

  try {
    const [directory, properties] = await Promise.all([
      getUniversities(),
      getPublishedProperties().catch(() => []),
    ]);
    const campusesWithHomes = new Set(
      properties.map((property) => property.university.trim().toLowerCase()),
    );

    // Surface campuses that actually have live listings first.
    universities = [...directory].sort((a, b) => {
      const aHasHomes = campusesWithHomes.has(a.name.trim().toLowerCase());
      const bHasHomes = campusesWithHomes.has(b.name.trim().toLowerCase());

      return Number(bHasHomes) - Number(aHasHomes);
    });
  } catch {
    // Keep the homepage usable if the public database lookup is temporarily unavailable.
  }

  return (
    <UniversitySearchSelect
      universities={universities}
      name="university"
      id="home-university-search"
      valueMode="name"
      required
      placeholder="Where do you study?"
      inputClassName="mt-0.5 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[var(--forest)] outline-none placeholder:font-normal placeholder:text-[var(--muted)]"
    />
  );
}

export default function HeroV2() {
  return (
    <section className="relative bg-[var(--paper)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-[radial-gradient(ellipse_at_14%_0%,rgb(232_98_44_/_10%),transparent_58%)]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:py-16 lg:min-h-[660px] lg:grid-cols-[1.06fr_0.94fr] lg:gap-14 lg:px-8 lg:py-20">
        <div className="ui-enter relative z-20">
          <p className="inline-flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--landing-orange)]">
            <span
              aria-hidden="true"
              className="h-px w-8 bg-[var(--landing-orange)]"
            />
            Student housing, made clear
          </p>

          <h1 className="mt-5 max-w-[16ch] font-serif text-[2.85rem] leading-[0.95] tracking-[-0.04em] text-[var(--forest)] sm:text-[3.7rem] lg:text-[4.5rem]">
            Know the room.
            <span className="mt-1 block italic text-[var(--landing-orange)]">
              Before the keys.
            </span>
          </h1>

          <p className="mt-5 max-w-lg text-base leading-7 text-[var(--muted)] sm:text-lg sm:leading-8">
            Compare rent, room type, required fees and availability near your
            campus. Then request an inspection before you decide.
          </p>

          <form
            action="/explore"
            method="get"
            className="mt-7 max-w-xl"
            aria-label="Search student accommodation"
          >
            <div className="rounded-2xl border border-[var(--border)] bg-white p-2 shadow-[0_24px_50px_-30px_rgb(16_42_86_/_45%)]">
              <div className="grid gap-1 sm:grid-cols-[1.55fr_1fr_auto] sm:items-stretch">
                <div className="rounded-xl px-3.5 py-2.5 transition focus-within:bg-[var(--landing-sand)]/60">
                  <label
                    htmlFor="home-university-search"
                    className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]"
                  >
                    University
                  </label>
                  <Suspense
                    fallback={
                      <UniversitySearchSelect
                        universities={[]}
                        name="university"
                        id="home-university-search"
                        valueMode="name"
                        required
                        placeholder="Where do you study?"
                        inputClassName="mt-0.5 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[var(--forest)] outline-none placeholder:font-normal placeholder:text-[var(--muted)]"
                      />
                    }
                  >
                    <HeroUniversitySelect />
                  </Suspense>
                </div>

                <div
                  aria-hidden="true"
                  className="mx-3 h-px bg-[var(--border)] sm:hidden"
                />

                <div className="rounded-xl px-3.5 py-2.5 transition focus-within:bg-[var(--landing-sand)]/60 sm:border-l sm:border-[var(--border)]">
                  <label
                    htmlFor="home-budget"
                    className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]"
                  >
                    Max budget{" "}
                    <span className="font-medium normal-case tracking-normal">
                      optional
                    </span>
                  </label>
                  <div className="relative">
                    <select
                      id="home-budget"
                      name="budget"
                      defaultValue=""
                      className="mt-0.5 w-full appearance-none border-0 bg-transparent p-0 pr-5 text-sm font-semibold text-[var(--forest)] outline-none"
                    >
                      <option value="">Any budget</option>
                      <option value="250000">Up to ₦250,000</option>
                      <option value="500000">Up to ₦500,000</option>
                      <option value="750000">Up to ₦750,000</option>
                      <option value="1000000">Up to ₦1,000,000</option>
                      <option value="1500000">Up to ₦1,500,000</option>
                      <option value="2000000">Up to ₦2,000,000</option>
                      <option value="3000000">Up to ₦3,000,000</option>
                      <option value="5000000">Up to ₦5,000,000</option>
                      <option value="10000000">Up to ₦10,000,000</option>
                    </select>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      className="pointer-events-none absolute right-0 top-1/2 size-3.5 -translate-y-1/2 text-[var(--muted)]"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="m5 8 5 5 5-5" />
                    </svg>
                  </div>
                </div>

                <button
                  type="submit"
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[var(--landing-orange)] px-6 text-sm font-bold text-white transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-orange)] sm:min-h-0"
                >
                  Search
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    className="size-4"
                    stroke="currentColor"
                    strokeWidth="1.9"
                  >
                    <circle cx="8.75" cy="8.75" r="5.75" />
                    <path d="m13 13 4 4" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[var(--muted)]">
                Free to browse. No account needed.
              </p>
              <Link
                href="/explore"
                className="font-bold text-[var(--forest)] underline decoration-[var(--landing-orange)] decoration-2 underline-offset-4 transition hover:text-[var(--landing-blue)]"
              >
                Browse all homes →
              </Link>
            </div>
          </form>
        </div>

        <div className="ui-enter relative z-0 min-h-[400px] overflow-hidden rounded-2xl bg-[var(--landing-navy)] sm:min-h-[500px] lg:min-h-[600px]">
          <Image
            src={heroImageUrl}
            alt="A warmly lit student home at dusk"
            fill
            priority
            sizes="(min-width: 1024px) 44vw, 100vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(180deg,rgb(16_42_86_/_6%)_0%,rgb(16_42_86_/_16%)_52%,rgb(16_42_86_/_70%)_100%)]"
          />

          <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--forest)] backdrop-blur">
            Example listing
          </div>

          <div className="absolute inset-x-4 bottom-4 rounded-xl bg-white/95 p-4 shadow-[0_20px_50px_-20px_rgb(16_42_86_/_55%)] backdrop-blur sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[310px] sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--emerald)]">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-[var(--emerald)]"
                />
                Verified
              </span>
              <span className="text-[11px] font-medium text-[var(--muted)]">
                8 min to campus
              </span>
            </div>

            <p className="mt-2 font-serif text-xl leading-tight text-[var(--forest)]">
              Self-contained studio, Malete
            </p>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[var(--forest)]">
                ₦500,000
              </span>
              <span className="text-xs font-medium text-[var(--muted)]">
                / year
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3 text-center">
              <div>
                <p className="text-sm font-bold text-[var(--forest)]">12</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--muted)]">
                  Rooms
                </p>
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--landing-orange)]">
                  2 left
                </p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--muted)]">
                  Available
                </p>
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--forest)]">1</p>
                <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--muted)]">
                  Sleeps
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
