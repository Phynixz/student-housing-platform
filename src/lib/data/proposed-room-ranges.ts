import "server-only";

import type { ProposedRoomRange } from "@/lib/provider/proposed-room-ranges";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

function isMissingRoomRanges(error: unknown) {
  return error instanceof Error &&
    /"code"\s*:\s*"42703"/.test(error.message) &&
    error.message.includes("proposed_room_ranges");
}

export async function getLandlordProposedRoomRanges(submissionId: string | null) {
  try {
    const rows = await supabaseAuthenticatedRest<Array<{ proposed_room_ranges: ProposedRoomRange[] }>>(
      submissionId
        ? `property_detail_submissions?id=eq.${encodeURIComponent(submissionId)}&select=proposed_room_ranges&limit=1`
        : "property_detail_submissions?select=proposed_room_ranges&limit=0",
    );
    if (submissionId && (!rows[0] || !Array.isArray(rows[0].proposed_room_ranges))) {
      throw new Error("Property room proposal is unavailable.");
    }
    return { available: true, ranges: submissionId ? rows[0].proposed_room_ranges : [] };
  } catch (error) {
    if (!isMissingRoomRanges(error)) throw error;
    console.warn("Room-range proposals require a database update.");
    return { available: false, ranges: [] };
  }
}

export async function getApprovedRoomRanges() {
  try {
    const rows = await supabaseSecretRest<Array<{
      id: string;
      property_id: string;
      reported_physical_room_count: number | null;
      proposed_room_ranges: ProposedRoomRange[];
    }>>(
      "property_detail_submissions?status=eq.approved&select=id,property_id,reported_physical_room_count,proposed_room_ranges&order=updated_at.desc,id.desc",
    );
    const seen = new Set<string>();
    return {
      available: true,
      submissions: rows.filter((row) => {
        if (!Array.isArray(row.proposed_room_ranges)) throw new Error("An approved room proposal is invalid.");
        if (seen.has(row.property_id)) return false;
        seen.add(row.property_id);
        return true;
      }),
    };
  } catch (error) {
    if (!isMissingRoomRanges(error)) throw error;
    console.warn("Room-range proposals require a database update.");
    return { available: false, submissions: [] };
  }
}
