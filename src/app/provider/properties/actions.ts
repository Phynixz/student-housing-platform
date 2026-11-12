"use server";

import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

interface SubmittableProperty {
  id: string;
  description: string;
  property_images: Array<{ id: string }>;
  room_types: Array<{
    id: string;
    name: string;
    annual_rent: number;
    capacity: number;
    total_count: number;
    available_count: number;
    property_fees: Array<{ id: string; label: string; amount: number }>;
  }>;
}

function workspaceMessage(message: string) {
  return `/list-property?message=${encodeURIComponent(message)}`;
}

function propertyEditMessage(propertyId: string, message: string) {
  return `/provider/properties/${encodeURIComponent(
    propertyId,
  )}/edit?message=${encodeURIComponent(message)}`;
}

export async function submitPropertyForReview(formData: FormData) {
  const { user, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/list-property");
  }

  if (!provider) {
    redirect("/provider/onboarding");
  }

  if (provider.provider_type === "agent") {
    redirect(
      workspaceMessage("Only the property owner can submit a listing for review."),
    );
  }

  const propertyId = String(formData.get("propertyId") ?? "").trim();

  if (!propertyId) {
    redirect(workspaceMessage("Property could not be submitted."));
  }

  let property: SubmittableProperty | null = null;

  try {
    const rows = await supabaseAuthenticatedRest<SubmittableProperty[]>(
      `properties?id=eq.${encodeURIComponent(
        propertyId,
      )}&provider_id=eq.${encodeURIComponent(
        provider.id,
      )}&select=id,description,property_images(id),room_types(id,name,annual_rent,capacity,total_count,available_count,property_fees(id,label,amount))&limit=1`,
    );

    property = rows[0] ?? null;
  } catch {
    redirect(workspaceMessage("Property could not be submitted."));
  }

  if (!property) {
    redirect(workspaceMessage("Property could not be submitted."));
  }

  if (property.description.trim().length < 20) {
    redirect(
      propertyEditMessage(
        property.id,
        "Write a property description of at least 20 characters before submitting.",
      ),
    );
  }

  if (property.room_types.length === 0) {
    redirect(
      propertyEditMessage(
        property.id,
        "Add at least one room type before submitting for review.",
      ),
    );
  }

  const invalidRoom = property.room_types.find(
    (room) =>
      Number(room.annual_rent) <= 0 ||
      room.capacity < 1 ||
      room.total_count < 1 ||
      room.available_count < 0 ||
      room.available_count > room.total_count,
  );

  if (invalidRoom) {
    redirect(
      propertyEditMessage(
        property.id,
        `Fix the rent, capacity or availability for "${invalidRoom.name}" before submitting.`,
      ),
    );
  }

  const invalidFee = property.room_types
    .flatMap((room) =>
      room.property_fees.map((fee) => ({ room: room.name, fee })),
    )
    .find(
      ({ fee }) =>
        !fee.label.trim() || Number(fee.amount) < 0,
    );

  if (invalidFee) {
    redirect(
      propertyEditMessage(
        property.id,
        `Fix the "${invalidFee.fee.label || "unnamed"}" fee for "${invalidFee.room}" before submitting.`,
      ),
    );
  }

  if (property.property_images.length === 0) {
    redirect(
      `/provider/properties/${encodeURIComponent(
        property.id,
      )}/images?message=${encodeURIComponent(
        "Add at least one real property photo before submitting for review.",
      )}`,
    );
  }

  let destination = "";

  try {
    const rows = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      `properties?id=eq.${encodeURIComponent(
        propertyId,
      )}&provider_id=eq.${encodeURIComponent(provider.id)}&select=id`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          publication_status: "pending_review",
          verification_status: "pending",
        }),
      },
    );

    if (rows.length === 0) {
      destination = workspaceMessage("Property could not be submitted.");
    }
  } catch {
    destination = workspaceMessage("Property could not be submitted.");
  }

  if (destination) {
    redirect(destination);
  }

  redirect(workspaceMessage("Property submitted for review."));
}
