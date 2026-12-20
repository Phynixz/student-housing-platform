import SupportContent from "@/components/SupportContent";
import { Suspense } from "react";

import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
interface SupportPageProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
}

export default function SupportPage({ searchParams }: SupportPageProps) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <main className="flex-1 bg-[var(--paper)]">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl animate-pulse px-5 py-16 lg:px-8">
              <div className="h-12 max-w-lg rounded-xl bg-[var(--cream)]" />
              <div className="mt-8 h-80 rounded-3xl bg-white" />
            </div>
          }
        >
          <SupportContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
