import { Suspense } from "react";

import AuthLoadingSkeleton from "@/components/auth/AuthLoadingSkeleton";
import SignupContent from "@/components/auth/SignupContent";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";

interface SignupPageProps {
  searchParams: Promise<{
    accountType?: string;
    error?: string;
    next?: string;
  }>;
}

export const metadata = {
  title: "Create your account",
  description:
    "Create a De Crown Cottage account to continue your accommodation journey.",
};

export default function SignupPage({ searchParams }: SignupPageProps) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <main className="auth-page flex-1">
        <Suspense
          fallback={
            <div className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
              <AuthLoadingSkeleton />
            </div>
          }
        >
          <SignupContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
