import "server-only";

import { supabasePublicRest } from "@/lib/supabase/public-rest";

interface ApprovedPropertyDetails {
  description: string;
  facility_notes: string;
  security_details: string;
  utility_details: string;
  connectivity_details: string;
}

export async function getApprovedPropertyDetails(propertyId: string) {
  try {
    const rows = await supabasePublicRest<ApprovedPropertyDetails[]>(
      `approved_property_details?property_id=eq.${encodeURIComponent(
        propertyId,
      )}&select=description,facility_notes,security_details,utility_details,connectivity_details&limit=1`,
      { cache: "no-store" },
    );

    return rows[0] ?? null;
  } catch (error) {
    if (
      error instanceof Error &&
      /"code"\s*:\s*"PGRST205"/.test(error.message)
    ) {
      return null;
    }

    throw error;
  }
}
