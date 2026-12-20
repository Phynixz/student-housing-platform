"use server";

import { adminRest as supabaseSecretRest } from "@/lib/admin/rest";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/admin/admin-session";
import { requireAdmin } from "@/lib/data/admin";

export async function updatePropertyDescription(formData: FormData) {
  await requireAdmin("/admin/properties");
  const propertyId = String(formData.get("propertyId") ?? "");
  const expected = String(formData.get("expectedDescription") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const session = await getAdminSession();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(propertyId))
    redirect("/admin/properties?error=Property+not+found.");
  const destination = "/admin/properties?property=" + encodeURIComponent(propertyId);
  if (!session?.email || description.length > 4000 || expected.length > 4000)
    redirect(destination + "&error=" + encodeURIComponent("Check the description and try again."));
  let failed = false;
  try {
    const result = await supabaseSecretRest<string>("rpc/admin_update_property_description", {
      method: "POST",
      body: JSON.stringify({
        p_property_id: propertyId,
        p_expected_description: expected,
        p_description: description,
        p_actor_email: session.email,
      }),
    });
    failed = result !== propertyId;
  } catch {
    console.error("Admin property description update failed.");
    failed = true;
  }
  if (failed)
    redirect(
      destination +
        "&error=" +
        encodeURIComponent(
          "Description could not be saved. Refresh and resolve any active landlord submission before trying again.",
        ),
    );
  redirect(destination + "&message=" + encodeURIComponent("Description saved."));
}

export async function disableListing(formData: FormData) {
  await requireAdmin("/admin/properties");
  const id = String(formData.get("propertyId"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!/^[a-f0-9-]{36}$/i.test(id)) redirect("/admin/properties");
  const path = "/admin/properties?property=" + id;
  if (!reason || reason.length > 1000 || !formData.has("confirmed"))
    redirect(path + "&error=Confirm+and+enter+a+reason.");
  const saved = await supabaseSecretRest<boolean>("rpc/disable_listing", {
    method: "POST",
    body: JSON.stringify({ p_id: id, p_version: formData.get("version"), p_reason: reason }),
  }).catch(() => false);
  redirect(
    path +
      (saved ? "&message=Listing+archived." : "&error=Could+not+archive.+Refresh+and+check+the+listing."),
  );
}
