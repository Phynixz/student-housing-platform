import Image from "next/image";
import { Suspense } from "react";

import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import { getUniversities } from "@/lib/data/universities";

async function CampusField() {
  const universities = await getUniversities().catch(() => []);
  return universities.length > 0 ? (
    <UniversitySearchSelect
      universities={universities}
      name="university"
      id="home-university-search"
      valueMode="name"
      placeholder="Any university"
      inputClassName="w-full bg-transparent py-2 text-base text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
    />
  ) : (
    <input id="home-university-search" readOnly placeholder="University search unavailable" className="w-full py-2 text-sm text-[var(--muted)]" />
  );
}

export default function HeroV2() {
  return (
    <section className="bg-[var(--paper)] pb-9 sm:pb-12">
      <div className="relative isolate flex min-h-[22rem] items-end bg-[#0c213c] text-white sm:min-h-[29rem] lg:min-h-[32rem]">
        <Image
          src="/images/de-crown-courtyard.jpg"
          alt="Illustrative student residence courtyard"
          fill
          preload
          sizes="100vw"
          className="z-0 object-cover object-[64%_center] lg:object-center"
        />
        <div className="absolute inset-0 z-10 bg-linear-to-t from-[#0a1c34]/95 via-[#0a1c34]/65 to-[#0a1c34]/10 lg:bg-linear-to-r lg:from-[#0a1c34]/95 lg:via-[#0a1c34]/75 lg:to-[#0a1c34]/5" />
        <p className="absolute right-5 top-4 z-20 rounded bg-[#0a1c34]/85 px-2 py-1 text-xs text-white/90 lg:bottom-13 lg:top-auto">Illustrative residence</p>
        <div className="relative z-20 mx-auto w-full max-w-7xl px-5 pb-12 pt-24 sm:px-8 sm:pb-19 lg:px-10 lg:pb-22">
          <p className="font-mono text-xs font-semibold tracking-[0.19em] text-[#f6cb83] uppercase">Student accommodation</p>
          <h1 className="mt-4 max-w-3xl font-serif text-[clamp(2.625rem,7.3vw,6.6rem)] font-medium leading-[0.95] tracking-[-0.065em]">
            Find your place<br />near campus.
          </h1>
          <p className="mt-5 max-w-md text-sm leading-6 text-white/90 sm:text-base">
            Compare residences, see the full annual cost and choose the exact room you want for your academic session.
          </p>
        </div>
      </div>
      <div className="relative mx-auto -mt-5 max-w-7xl px-5 sm:-mt-8 sm:px-8 lg:px-10">
        <form action="/explore" method="get" aria-label="Search student accommodation"
          className="grid rounded-xl border border-[var(--border)] bg-white shadow-[0_10px_30px_-18px_#102a5666] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_auto] sm:items-stretch">
          <div className="min-w-0 px-4 py-3 sm:px-6 sm:py-4">
            <label htmlFor="home-university-search" className="block text-xs font-bold text-[var(--ink)]">University</label>
            <Suspense fallback={<p role="status" className="py-2 text-sm text-[var(--muted)]">Loading universities…</p>}>
              <CampusField />
            </Suspense>
          </div>
          <label className="min-w-0 border-t border-[var(--border)] px-4 py-3 sm:border-l sm:border-t-0 sm:px-6 sm:py-4">
            <span className="block text-xs font-bold text-[var(--ink)]">Area or residence</span>
            <input name="location" type="search" placeholder="e.g. Malete" className="w-full py-2 text-base text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]" />
          </label>
          <div className="px-4 pb-4 sm:flex sm:items-center sm:px-4 sm:py-3">
            <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-4 rounded-lg bg-[#f2c572] px-5 text-sm font-bold text-[var(--ink)] hover:bg-[#f7d599] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]">
              Find homes <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
