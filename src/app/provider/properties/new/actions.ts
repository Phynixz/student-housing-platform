"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function errorUrl(message: string) {
  return `/provider/properties/new?error=${encodeURIComponent(message)}`;
}

interface ParsedFee {
  label: string;
  amount: number;
  required: boolean;
}

interface ParsedRoom {
  name: string;
  annualRent: number;
  capacity: number;
  totalCount: number;
  availableCount: number;
  fees: ParsedFee[];
}

function parseRooms(raw: string): { rooms: ParsedRoom[]; error?: string } {
  let payload: unknown;

  try {
    payload = JSON.parse(raw);
  } catch {
    return { rooms: [], error: "The room types could not be read. Refresh and try again." };
  }

  if (!Array.isArray(payload) || payload.length === 0) {
    return { rooms: [], error: "Add at least one room type." };
  }

  const rooms: ParsedRoom[] = [];
  const seenNames = new Set<string>();

  for (const [index, item] of payload.entries()) {
    if (!item || typeof item !== "object") {
      return { rooms: [], error: `Room type ${index + 1} is invalid.` };
    }

    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    const annualRent = Number(row.annualRent);
    const capacity = Number(row.capacity);
    const totalCount = Number(row.totalCount);
    const availableCount = Number(row.availableCount);

    if (name.length < 2) {
      return { rooms: [], error: `Room type ${index + 1}: enter a room type name.` };
    }

    if (seenNames.has(name.toLowerCase())) {
      return { rooms: [], error: "Room type names must be unique." };
    }

    seenNames.add(name.toLowerCase());

    if (!Number.isFinite(annualRent) || annualRent <= 0) {
      return { rooms: [], error: `Room type ${index + 1}: enter a valid annual rent.` };
    }

    if (!Number.isInteger(capacity) || capacity < 1) {
      return { rooms: [], error: `Room type ${index + 1}: capacity must be at least 1.` };
    }

    if (!Number.isInteger(totalCount) || totalCount < 1) {
      return { rooms: [], error: `Room type ${index + 1}: total rooms must be at least 1.` };
    }

    if (
      !Number.isInteger(availableCount) ||
      availableCount < 0 ||
      availableCount > totalCount
    ) {
      return {
        rooms: [],
        error: `Room type ${index + 1}: available rooms must be between 0 and the total.`,
      };
    }

    const fees: ParsedFee[] = [];
    const feeRows = Array.isArray(row.fees) ? row.fees : [];

    for (const feeItem of feeRows) {
      if (!feeItem || typeof feeItem !== "object") {
        continue;
      }

      const fee = feeItem as Record<string, unknown>;
      const label = typeof fee.label === "string" ? fee.label.trim() : "";
      const amount = Number(fee.amount);

      if (!label) {
        continue;
      }

      if (!Number.isFinite(amount) || amount < 0) {
        return {
          rooms: [],
          error: `Room type ${index + 1}: enter a valid amount for the "${label}" fee.`,
        };
      }

      fees.push({
        label,
        amount,
        required: fee.required !== false,
      });
    }

    rooms.push({
      name,
      annualRent,
      capacity,
      totalCount,
      availableCount,
      fees,
    });
  }

  return { rooms };
}

async function insertRoom(propertyId: string, room: ParsedRoom) {
  const inserted = await supabaseAuthenticatedRest<Array<{ id: string }>>(
    "room_types?select=id",
    {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({
        property_id: propertyId,
        name: room.name,
        annual_rent: room.annualRent,
        capacity: room.capacity,
        total_count: room.totalCount,
        available_count: room.availableCount,
        availability_updated_at: new Date().toISOString(),
      }),
    },
  );

  const roomTypeId = inserted[0]?.id;

  if (!roomTypeId) {
    throw new Error("The room type could not be created.");
  }

  if (room.fees.length > 0) {
    await supabaseAuthenticatedRest("property_fees", {
      method: "POST",
      prefer: "return=minimal",
      body: JSON.stringify(
        room.fees.map((fee) => ({
          room_type_id: roomTypeId,
          label: fee.label,
          amount: fee.amount,
          required: fee.required,
        })),
      ),
    });
  }

  return roomTypeId;
}

export async function createPropertyDraft(formData: FormData) {
  const { user, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/provider/properties/new");
  }

  if (!provider) {
    redirect("/provider/onboarding?next=/provider/properties/new");
  }

  if (provider.provider_type === "agent") {
    redirect(
      "/list-property?message=Agents+manage+properties+assigned+by+owners+and+cannot+create+owner+listings.",
    );
  }

  const name = String(formData.get("name") ?? "").trim();
  const universityId = String(formData.get("universityId") ?? "");
  const area = String(formData.get("area") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const distanceLabel = String(formData.get("distanceLabel") ?? "").trim();

  if (name.length < 3) {
    redirect(errorUrl("Enter a property name with at least 3 characters."));
  }

  if (!universityId) {
    redirect(errorUrl("Choose the university this property serves."));
  }

  if (area.length < 2) {
    redirect(errorUrl("Enter the property area or neighbourhood."));
  }

  if (description.length < 20) {
    redirect(errorUrl("Add a clearer property description (at least 20 characters)."));
  }

  const { rooms, error } = parseRooms(String(formData.get("roomsJson") ?? ""));

  if (error) {
    redirect(errorUrl(error));
  }

  const amenityIds = formData.getAll("amenities").map(String);
  const baseSlug = slugify(name) || "property";
  const slug = `${baseSlug}-${randomUUID().slice(0, 8)}`;
  const firstRoom = rooms[0];

  let createdPropertyId = "";

  try {
    const created = await supabaseAuthenticatedRest<{
      property_id: string;
      room_type_id: string;
      slug: string;
    }>("rpc/create_property_draft", {
      method: "POST",
      body: JSON.stringify({
        p_university_id: universityId,
        p_name: name,
        p_slug: slug,
        p_description: description,
        p_area: area,
        p_distance_label: distanceLabel || null,
        p_room_type_name: firstRoom.name,
        p_annual_rent: firstRoom.annualRent,
        p_total_count: firstRoom.totalCount,
        p_available_count: firstRoom.availableCount,
        p_fees: firstRoom.fees,
        p_amenity_ids: amenityIds,
      }),
    });

    createdPropertyId = created.property_id;
  } catch {
    redirect(
      errorUrl(
        "We could not save this property draft. Check the information and try again.",
      ),
    );
  }

  if (!createdPropertyId) {
    redirect("/list-property?message=Property+draft+created.");
  }

  if (rooms.length > 1) {
    try {
      for (const room of rooms.slice(1)) {
        await insertRoom(createdPropertyId, room);
      }
    } catch {
      redirect(
        `/provider/properties/${encodeURIComponent(
          createdPropertyId,
        )}/edit?message=${encodeURIComponent(
          "The property draft was created, but some room types could not be saved. Add them below.",
        )}`,
      );
    }
  }

  redirect(`/provider/properties/${createdPropertyId}/images`);
}
