import type { Metadata } from "next";
import Link from "next/link";

import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import { ComparedProperties } from "@/components/property/PropertyComparisonControls";

export const metadata: Metadata = { title: "Compare residences" };

export default function ComparePage() {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader showComparisonTray={false} />
      <main className="flex-1 bg-[var(--paper)]">
        <header className="border-b border-[#cad7e6] bg-[#eaf1f8]">
          <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-11 lg:px-10">
            <Link href="/explore" className="inline-flex min-h-9 items-center text-sm font-semibold text-[var(--ink)] underline underline-offset-4">← Explore homes</Link>
            <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-[var(--ink)] sm:text-6xl">Compare residences</h1>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Review location, facilities and annual costs for up to three homes selected on this device.</p>
          </div>
        </header>
        <div className="mx-auto max-w-7xl px-5 pb-10 sm:px-8 lg:px-10">
          <ComparedProperties />
        </div>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
