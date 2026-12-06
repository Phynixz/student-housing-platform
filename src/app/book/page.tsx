import type { Metadata } from "next";
import { Suspense } from "react";

import BookingExperienceContent from "@/components/booking/BookingExperienceContent";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";

export const metadata: Metadata = {
  title: "Plan your accommodation",
  description:
    "Compare approved student homes and temporarily hold a verified physical room.",
};

interface BookingPageProps {
  searchParams: Promise<{
    step?: string;
    universityId?: string;
    sessionId?: string;
    propertyId?: string;
    roomTypeId?: string;
    physicalRoomId?: string;
  }>;
}

function BookingLoading() {
  return (
    <main
      role="status"
      aria-label="Loading booking review"
      aria-busy="true"
      className="flex-1 bg-[var(--paper)]"
    >
      <span className="sr-only">Loading booking review…</span>
      <div className="border-b border-[var(--border)] bg-[var(--cream)] px-5 py-10">
        <div className="mx-auto max-w-7xl">
          <div className="h-4 w-32 animate-pulse rounded bg-[var(--border)]" />
          <div className="mt-7 h-10 max-w-xl animate-pulse rounded bg-white/70" />
          <div className="mt-3 h-5 max-w-2xl animate-pulse rounded bg-white/70" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-5 py-9 lg:px-8">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="h-12 animate-pulse border-b-2 border-[var(--border)] bg-white/50"
            />
          ))}
        </div>
        <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="h-80 animate-pulse rounded-2xl bg-[var(--cream)]" />
          <div className="h-64 animate-pulse border-t-4 border-[var(--gold)] bg-white" />
        </div>
      </div>
    </main>
  );
}

export default function BookingPage({ searchParams }: BookingPageProps) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <Suspense fallback={<BookingLoading />}>
        <BookingExperienceContent searchParams={searchParams} />
      </Suspense>
      <StudentSiteFooter />
    </div>
  );
}
