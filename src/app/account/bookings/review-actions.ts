"use server";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function requestReview(form: FormData) {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") redirect("/login");
  const kind = String(form.get("kind")),
    booking_id = String(form.get("booking")),
    reason = String(form.get("reason") ?? "").trim();
  try {
    if (
      kind !== "cancellation" ||
      !/^[a-f0-9-]{36}$/i.test(booking_id) ||
      reason.length < 5 ||
      reason.length > 1500
    )
      throw new Error();
    await supabaseSecretRest("financial_cases", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ student_id: user.id, booking_id, kind, reason }),
    });
  } catch {
    redirect("/account/bookings?error=Check+the+booking,+reason+and+any+open+requests.");
  }
  redirect("/account/bookings?message=Review+requested.+Your+booking+and+payments+are+unchanged.");
}
