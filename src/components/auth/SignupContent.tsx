import AuthShell from "@/components/auth/AuthShell";
import SignupForm from "@/components/auth/SignupForm";
import { safeNextPath } from "@/lib/supabase/auth-shared";

interface SignupContentProps {
  searchParams: Promise<{
    accountType?: string;
    error?: string;
    next?: string;
  }>;
}

export default async function SignupContent({
  searchParams,
}: SignupContentProps) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const isProviderJourney =
    params.accountType === "provider" ||
    (params.accountType !== "student" &&
      /^\/(?:list-property|provider)(?:\/|\?|$)/.test(nextPath));
  const isStudentJourney =
    params.accountType === "student" ||
    (params.accountType !== "provider" &&
      /^\/(?:book|account|properties)(?:\/|\?|$)/.test(nextPath));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <AuthShell
        eyebrow={
          isStudentJourney
            ? "Student account"
            : isProviderJourney
              ? "Landlord account"
              : "Your housing journey"
        }
        title={
          isStudentJourney
            ? "Continue with your room selection."
            : isProviderJourney
              ? "Continue with your property submission."
              : "Start with the right role."
        }
        description={
          isStudentJourney
            ? "Create your student account to return to the exact residence and room you selected."
            : isProviderJourney
              ? "Create your landlord account to submit a property for De Crown Agency review."
            : "Choose Tenant to find and track a place, or Landlord to manage student accommodation. Your workspace will match your choice."
        }
        secondaryText="Already have an account?"
        secondaryHref={`/login?next=${encodeURIComponent(nextPath)}`}
        secondaryLinkLabel="Sign in"
      >
        <SignupForm
          initialAccountType={
            isProviderJourney
              ? "provider"
              : isStudentJourney
                ? "student"
                : null
          }
          nextPath={nextPath}
          error={params.error}
          startAtDetails={
            Boolean(params.error) || isStudentJourney || isProviderJourney
          }
        />
      </AuthShell>
    </div>
  );
}
