"use server";

import { rejectLandlordOperation } from "@/lib/data/landlord-auth";

export async function updatePropertyDraft() {
  await rejectLandlordOperation(
    "Property records and pricing are managed or approved by De Crown Agency.",
  );
}
