"use server";

import { rejectLandlordOperation } from "@/lib/data/landlord-auth";

export async function updateInspectionStatus() {
  await rejectLandlordOperation(
    "De Crown Agency coordinates inspections and maintenance operations.",
  );
}
