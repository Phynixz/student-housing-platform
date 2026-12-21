"use server";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function requestChange(form: FormData) {
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile) redirect("/login");
  const student = profile.role === "student";
  const id = String(form.get("id"));
  const [kind, target] = String(form.get("kind")).split("/");
  const details = String(form.get("details") ?? "").trim();
  const intervention=String(form.get("intervention")??"");
  const price = ["rent", "fee"].includes(kind);
  const amount = String(form.get("amount") ?? "").trim();
  const date = String(form.get("date") ?? "");
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!uuid.test(id)) redirect("/");
  const destination = student ? "/account/bookings" : "/provider/properties/" + id;
  if (!student) await requireLandlord();
  try {
    if (
      (intervention && (student || kind!=="correction" || !uuid.test(intervention))) ||
      details.length < 5 ||
      details.length > 1500 ||
      !(
        student
          ? ["renewal", "transfer"]
          : ["correction", "pause", "archive", "display_name", "media", "rent", "fee"]
      ).includes(kind)
    )
      throw new Error();
    if (
      price &&
      (!uuid.test(target) ||
        !/^\d{1,10}(\.\d{1,2})?$/.test(amount) ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        date < new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" }))
    )
      throw new Error();
    const property = student
      ? (
          await supabaseSecretRest<{ property_id: string }[]>(
            "stay_directory?select=property_id&confirmed=is.true&student_user_id=eq." +
              user.id +
              "&id=eq." +
              id,
          )
        )[0]?.property_id
      : id;
    if (!property) throw new Error();
    await supabaseSecretRest("portal_requests", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({
        requester: user.id,
        property_id: property,
        booking_id: student ? id : null,
        ...(intervention ? {intervention_booking_id: intervention} : {}),
        kind,
        price_target: price ? target : null,
        details,
        amount_naira: price ? amount : null,
        effective_on: price ? date : null,
      }),
    });
  } catch {
    redirect(destination + "?error=Check+the+request,+effective+date+and+any+pending+requests.");
  }
  redirect(destination + "?message=Request+sent+to+the+agency.");
}
