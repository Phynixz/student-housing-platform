import "server-only";

import { getCurrentAccount } from "@/lib/data/account";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabasePublicRest } from "@/lib/supabase/public-rest";

export interface OpenAcademicSession {
  id: string;
  university_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
}

export type AcademicSessionOptions =
  | { status: "available"; sessions: OpenAcademicSession[] }
  | { status: "migration_unavailable" }
  | { status: "sign_in_required" }
  | { status: "student_account_required" };

function isMissingAcademicSessionsTable(error: unknown) {
  return (
    error instanceof Error &&
    /"code"\s*:\s*"(PGRST202|PGRST205)"/.test(error.message)
  );
}

export async function getOpenAcademicSessionOptions(
  universityId: string,
): Promise<AcademicSessionOptions> {
  const account = await getCurrentAccount();

  try {
    const sessions = account.user && account.profile?.role === "student"
      ? await supabaseAuthenticatedRest<OpenAcademicSession[]>(
          `academic_sessions?university_id=eq.${encodeURIComponent(universityId)}&status=eq.open&select=id,university_id,name,starts_on,ends_on&order=starts_on.asc`,
        )
      : await supabasePublicRest<OpenAcademicSession[]>(
          "rpc/get_public_open_academic_sessions",
          {
            method: "POST",
            body: JSON.stringify({ p_university_id: universityId }),
            cache: "no-store",
          },
        );

    return { status: "available", sessions };
  } catch (error) {
    if (isMissingAcademicSessionsTable(error)) {
      console.error("Academic session options are unavailable.", {
        code: error instanceof Error
          ? error.message.match(/"code"\s*:\s*"(PGRST202|PGRST205)"/)?.[1]
          : "unknown",
      });
      return { status: "migration_unavailable" };
    }

    if (error instanceof Error && error.message === "Authentication required.") {
      return { status: "sign_in_required" };
    }

    throw error;
  }
}
