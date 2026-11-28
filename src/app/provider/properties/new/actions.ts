"use server";

import { randomUUID } from "node:crypto";

import { redirect } from "next/navigation";

import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

function registrationError(message: string): never {
  redirect(`/provider/properties/new?error=${encodeURIComponent(message)}`);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function createPropertyDraft(formData: FormData) {
  const { provider } = await requireLandlord();
  const name = String(formData.get("name") ?? "").trim();
  const universityId = String(formData.get("universityId") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const distanceLabel = String(formData.get("distanceLabel") ?? "").trim();

  if (name.length < 3 || name.length > 120) {
    registrationError("Enter a hostel name between 3 and 120 characters.");
  }

  if (!universityId) {
    registrationError("Choose the university this hostel serves.");
  }

  if (area.length < 2 || area.length > 160) {
    registrationError("Enter an area or neighbourhood between 2 and 160 characters.");
  }

  if (description.length > 4000) {
    registrationError("Keep the property description under 4,000 characters.");
  }

  if (distanceLabel.length > 160) {
    registrationError("Keep the location note under 160 characters.");
  }

  const slug = `${slugify(name) || "hostel"}-${randomUUID().slice(0, 8)}`;
  let properties: Array<{ id: string }>;

  try {
    properties = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      "properties?select=id",
      {
        method: "POST",
        prefer: "return=representation",
        body: JSON.stringify({
          provider_id: provider.id,
          university_id: universityId,
          name,
          slug,
          description,
          area,
          distance_label: distanceLabel || null,
          publication_status: "draft",
          verification_status: "unverified",
        }),
      },
    );
  } catch {
    registrationError("The hostel could not be registered. Check the details and try again.");
  }

  const property = properties[0];

  if (!property) {
    registrationError("The hostel was not saved. Please try again.");
  }

  redirect(`/provider/properties/${property.id}?message=${encodeURIComponent("Hostel registered. Review the details, then submit it to De Crown Agency.")}`);
}
