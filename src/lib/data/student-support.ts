import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface StudentSupportRequest {
  id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export async function getStudentSupportRequests(userId: string) {
  try {
    const requests = await supabaseAuthenticatedRest<StudentSupportRequest[]>(
      `support_requests?user_id=eq.${encodeURIComponent(userId)}&select=id,category,subject,message,status,created_at&order=created_at.desc&limit=5`,
    );

    return { status: "available" as const, requests };
  } catch (error) {
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST205"/.test(error.message)
    ) {
      return { status: "unavailable" as const };
    }

    throw error;
  }
}
