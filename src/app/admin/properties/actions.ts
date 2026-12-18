"use server";

import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin/admin-session";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function updatePropertyDescription(formData: FormData) {
  await requireAdmin("/admin/properties");
  const propertyId = String(formData.get("propertyId") ?? "");
  const expected = String(formData.get("expectedDescription") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const session = await getAdminSession();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(propertyId)) redirect("/admin/properties?error=Property+not+found.");
  const destination = "/admin/properties?property=" + encodeURIComponent(propertyId);
  if (!session?.email || description.length > 4000 || expected.length > 4000) redirect(destination + "&error=" + encodeURIComponent("Check the description and try again."));
  let failed = false;
  try {
    const result = await supabaseSecretRest<string>("rpc/admin_update_property_description", {
      method: "POST", body: JSON.stringify({ p_property_id: propertyId, p_expected_description: expected, p_description: description, p_actor_email: session.email }),
    });
    failed = result !== propertyId;
  } catch {
    console.error("Admin property description update failed.");
    failed = true;
  }
  if (failed) redirect(destination + "&error=" + encodeURIComponent("Description could not be saved. Refresh and resolve any active landlord submission before trying again."));
  redirect(destination + "&message=" + encodeURIComponent("Description saved."));
}
