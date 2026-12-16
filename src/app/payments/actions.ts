"use server";

import { redirect } from "next/navigation";

export async function startAccommodationPayment() {
  const message = "Inspection-based checkout is unavailable because it does not reserve an exact room. Select a physical room instead.";
  redirect(`/account/payments?error=${encodeURIComponent(message)}`);
}
