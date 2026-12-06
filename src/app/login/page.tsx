import { Suspense } from "react";

import AuthLoadingSkeleton from "@/components/auth/AuthLoadingSkeleton";
import SigninContent from "@/components/auth/SigninContent";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";

interface LoginPageProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
    next?: string;
  }>;
}

export const metadata = {
  title: "Sign in",
  description:
    "Sign in to De Crown Cottage to continue with your student accommodation journey.",
};

export default function LoginPage({ searchParams }: LoginPageProps) {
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
          <SigninContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
