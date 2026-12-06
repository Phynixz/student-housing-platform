import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import { getUniversities, type University } from "@/lib/data/universities";

async function HeroUniversitySelect() {
  let universities: University[];
  try {
    universities = await getUniversities();
  } catch (error) {
    console.error("Homepage institution search could not load.", error);
    return (
      <p role="status" className="text-sm text-slate-600">
        Institution search is temporarily unavailable. You can still{" "}
        <Link href="/explore" className="font-semibold underline">browse published homes</Link>.
      </p>
    );
  }

  return (
    <UniversitySearchSelect
      universities={universities}
      name="university"
      id="home-university-search"
      valueMode="name"
      placeholder="All institutions"
      inputClassName="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56]"
    />
  );
}

export default function HeroV2() {
  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid items-stretch gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="flex flex-col justify-center space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-semibold tracking-wide text-[#c94e1d]">Student residences</p>
              <h1 className="max-w-xl font-serif text-[clamp(2.25rem,3.8vw,3.35rem)] leading-[1.1] tracking-tight text-[#102a56]">
                Find your place. Choose your exact room.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-600">
                Explore published residences, check verified room capacity for your academic session and review the full annual cost before reserving.
              </p>
            </div>
            <form action="/explore" method="get" aria-label="Search student accommodation" className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="home-university-search" className="mb-1.5 block text-xs font-medium text-slate-600">Institution or university</label>
                  <Suspense fallback={<p role="status" className="py-3 text-sm text-slate-500">Loading institutions…</p>}>
                    <HeroUniversitySelect />
                  </Suspense>
                </div>
                <label>
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">Location</span>
                  <input name="area" placeholder="Any location" className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56]" />
                </label>
                <label>
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">Maximum annual rent</span>
                  <select name="budget" defaultValue="" className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56]">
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
                </label>
              </div>
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-slate-500">Free to browse. No account needed.</span>
                <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#e8622c] px-6 text-sm font-medium text-white hover:bg-[#d55320] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]">
                  Search accommodation
                </button>
              </div>
            </form>
          </div>
          <div className="relative min-h-64 overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 sm:min-h-80 lg:min-h-[450px]">
            <Image src="/images/de-crown-courtyard.jpg" alt="Illustrative student residence courtyard" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
            <span className="absolute bottom-4 left-4 border border-white/70 bg-white/95 px-3 py-1 text-xs text-[#102a56]">Illustrative residence</span>
          </div>
        </div>
      </div>
    </section>
  );
}
