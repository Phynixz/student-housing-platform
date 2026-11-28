"use server";

import { rejectLandlordOperation } from "@/lib/data/landlord-auth";

export async function assignAgentToProperty() {
  await rejectLandlordOperation(
    "Property operations and agent assignments are managed by De Crown Agency.",
  );
}

export async function removeAgentFromProperty() {
  await rejectLandlordOperation(
    "Property operations and agent assignments are managed by De Crown Agency.",
  );
}
