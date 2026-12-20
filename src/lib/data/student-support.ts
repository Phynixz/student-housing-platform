import type { Reply } from "@/components/SupportThread";
import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

export interface StudentSupportRequest {
  id: string;
  category: string;
  support_messages: Reply[];
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export async function getStudentSupportRequests(userId: string) {
  try {
    const requests = await supabaseAuthenticatedRest<StudentSupportRequest[]>(
      `support_requests?user_id=eq.${encodeURIComponent(userId)}&select=id,category,subject,message,status,created_at,support_messages(id,sender,message,created_at)&support_messages.order=created_at.asc&order=updated_at.desc`,
    );

    return { status: "available" as const, requests };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST205"/.test(error.message)) {
      return { status: "unavailable" as const };
    }

    throw error;
  }
}
