import { Suspense } from "react";
import { redirect } from "next/navigation";

import StudentAccountContent, {
  type StudentAccountSection,
} from "@/components/account/StudentAccountContent";
import { getCurrentAccount } from "@/lib/data/account";

interface StudentAccountRouteProps {
  section: StudentAccountSection;
  searchParams?: Promise<{
    error?: string;
    message?: string;
    next?: string;
    bookingId?: string;
  }>;
}

const sectionPaths: Record<StudentAccountSection, string> = {
  overview: "/account",
  bookings: "/account/bookings",
  stays: "/account/stays",
  cancellations: "/account/cancellations",
  application: "/account/application",
  payments: "/account/payments",
  compare: "/account/compare",
  inspections: "/account/inspections",
  profile: "/account/profile",
};

async function StudentAccountWorkspace({
  section,
  searchParams,
}: StudentAccountRouteProps) {
  const account = await getCurrentAccount();

  if (!account.user) {
    redirect(`/login?next=${encodeURIComponent(sectionPaths[section])}`);
  }

  return (
    <StudentAccountContent
      user={account.user}
      profile={account.profile}
      section={section}
      searchParams={searchParams}
    />
  );
}

function StudentAccountLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading student portal"
      className="student-experience min-h-screen flex-1 bg-[var(--paper)]"
    >
      <span className="sr-only">Loading student portal…</span>
      <div className="ui-skeleton fixed inset-y-0 left-0 hidden w-60 border-r border-[#e2dccf] lg:block" />
      <div className="lg:pl-60">
        <div className="ui-skeleton h-16 border-b border-[#e2dccf]" />
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 xl:px-10 xl:py-10">
          <div className="ui-skeleton h-24 rounded-lg" />
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="ui-skeleton h-72 rounded-lg" />
            <div className="ui-skeleton h-72 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StudentAccountRoute({
  section,
  searchParams,
}: StudentAccountRouteProps) {
  return (
    <Suspense fallback={<StudentAccountLoading />}>
      <StudentAccountWorkspace section={section} searchParams={searchParams} />
    </Suspense>
  );
}
