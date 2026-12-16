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
    arrangement?: string;
  }>;
}

function BookingLoading() {
  return (
    <main
      role="status"
      aria-label="Loading booking review"
      aria-busy="true"
      className="dc-journey flex-1"
    >
      <span className="sr-only">Loading booking review…</span>
      <div className="border-b border-[var(--dc-line)] bg-[var(--dc-mist)] py-8">
        <div className="dc-wrap grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div>
            <div className="ui-skeleton h-4 w-32 rounded" />
            <div className="ui-skeleton mt-6 h-13 max-w-xl rounded-lg" />
            <div className="ui-skeleton mt-3 h-5 max-w-2xl rounded" />
          </div>
          <div className="ui-skeleton h-16 rounded-xl lg:h-32" />
        </div>
      </div>
      <div className="dc-wrap py-7">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="ui-skeleton h-64 rounded-2xl" />
          <div className="ui-skeleton h-44 rounded-2xl" />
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
