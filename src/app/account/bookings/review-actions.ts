"use server";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function requestReview(form: FormData) {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") redirect("/login");
  const cause = String(form.get("cause") ?? "change_of_mind");
  const kind = String(form.get("kind")),
    booking_id = String(form.get("booking")),
    reason = String(form.get("reason") ?? "").trim();
  try {
    if (
      kind !== "cancellation" ||
      !["change_of_mind", "unavailable", "defect", "misrepresentation", "breach"].includes(cause) ||
      !/^[a-f0-9-]{36}$/i.test(booking_id) ||
      reason.length < 5 ||
      reason.length > 1500
    )
      throw new Error();
    await supabaseSecretRest("rpc/request_cancellation", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ p_booking: booking_id, p_cause: cause, p_reason: reason }),
    });
  } catch {
    redirect("/account/cancellations?error=Check+the+booking,+reason+and+any+open+requests.");
  }
  redirect("/account/cancellations?message=Review+requested.+Your+booking+and+payments+are+unchanged.");
}
