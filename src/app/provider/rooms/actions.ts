"use server";

import { rejectLandlordOperation } from "@/lib/data/landlord-auth";

export async function updateRoomAvailability() {
  await rejectLandlordOperation(
    "Room inventory and availability are managed by De Crown Agency.",
  );
}
