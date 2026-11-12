"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentProvider } from "@/lib/data/providers";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

function editUrl(propertyId: string, message?: string) {
  const params = new URLSearchParams();

  if (message) {
    params.set("message", message);
  }

  const suffix = params.toString() ? `?${params.toString()}` : "";
  return `/provider/properties/${encodeURIComponent(propertyId)}/edit${suffix}`;
}

interface ParsedFee {
  label: string;
  amount: number;
  required: boolean;
}

interface ParsedRoom {
  id: string | null;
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
    const id =
      typeof row.id === "string" && row.id.trim() ? row.id.trim() : null;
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

      fees.push({ label, amount, required: fee.required !== false });
    }

    rooms.push({
      id,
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

interface ExistingRoom {
  id: string;
  name: string;
  total_count: number;
  available_count: number;
}

async function getExistingRooms(propertyId: string) {
  return supabaseAuthenticatedRest<ExistingRoom[]>(
    `room_types?property_id=eq.${encodeURIComponent(
      propertyId,
    )}&select=id,name,total_count,available_count`,
  );
}

async function replaceFees(roomTypeId: string, fees: ParsedFee[]) {
  await supabaseAuthenticatedRest(
    `property_fees?room_type_id=eq.${encodeURIComponent(roomTypeId)}`,
    { method: "DELETE" },
  );

  if (fees.length === 0) {
    return;
  }

  await supabaseAuthenticatedRest("property_fees", {
    method: "POST",
    prefer: "return=minimal",
    body: JSON.stringify(
      fees.map((fee) => ({
        room_type_id: roomTypeId,
        label: fee.label,
        amount: fee.amount,
        required: fee.required,
      })),
    ),
  });
}

async function roomHasInspection(roomTypeId: string) {
  const rows = await supabaseAuthenticatedRest<Array<{ id: string }>>(
    `inspection_requests?room_type_id=eq.${encodeURIComponent(
      roomTypeId,
    )}&select=id&limit=1`,
  );

  return rows.length > 0;
}

export async function updatePropertyDraft(formData: FormData) {
  const { user, provider } = await getCurrentProvider();

  if (!user) {
    redirect("/login?next=/list-property");
  }

  if (!provider) {
    redirect("/provider/onboarding");
  }

  if (provider.provider_type === "agent") {
    redirect("/list-property?message=Agents+cannot+edit+owner+listing+details.");
  }

  const propertyId = String(formData.get("propertyId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const universityId = String(formData.get("universityId") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const distanceLabel = String(formData.get("distanceLabel") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();

  if (!propertyId) {
    redirect("/list-property?message=Property+could+not+be+identified.");
  }

  const error = (message: string) => redirect(editUrl(propertyId, message));

  if (name.length < 3) {
    error("Enter a property name with at least 3 characters.");
  }

  if (!universityId) {
    error("Choose the university this property serves.");
  }

  if (area.length < 2) {
    error("Enter the property area or neighbourhood.");
  }

  if (description.length < 20) {
    error("Add a clearer property description of at least 20 characters.");
  }

  const { rooms, error: roomsError } = parseRooms(
    String(formData.get("roomsJson") ?? ""),
  );

  if (roomsError) {
    error(roomsError);
  }

  const amenityIds = formData.getAll("amenities").map(String);

  let existingRooms: ExistingRoom[] = [];

  try {
    existingRooms = await getExistingRooms(propertyId);
  } catch {
    error("We could not load this property's room types. Refresh and try again.");
  }

  const existingById = new Map(existingRooms.map((room) => [room.id, room]));
  const submittedIds = new Set(
    rooms.map((room) => room.id).filter((id): id is string => Boolean(id)),
  );

  // Validate that every submitted id really belongs to this property.
  for (const id of submittedIds) {
    if (!existingById.has(id)) {
      error("One of the room types does not belong to this property. Refresh and try again.");
    }
  }

  const removedRooms = existingRooms.filter((room) => !submittedIds.has(room.id));

  try {
    for (const room of removedRooms) {
      if (await roomHasInspection(room.id)) {
        error(
          `"${room.name}" has student inspection requests and cannot be removed. Keep it and set its availability instead.`,
        );
      }

      await supabaseAuthenticatedRest(
        `room_types?id=eq.${encodeURIComponent(
          room.id,
        )}&property_id=eq.${encodeURIComponent(propertyId)}`,
        { method: "DELETE" },
      );
    }
  } catch (caught) {
    if (caught instanceof Error && caught.message.includes("NEXT_REDIRECT")) {
      throw caught;
    }

    error(
      "A room type with existing inspection or payment records could not be removed. Keep it and set its availability instead.",
    );
  }

  // Renaming rooms can collide with the unique(property_id, name) constraint
  // when two names are swapped. Move every changed name aside first.
  try {
    for (const room of rooms) {
      if (!room.id) {
        continue;
      }

      const existing = existingById.get(room.id);

      if (existing && existing.name !== room.name) {
        await supabaseAuthenticatedRest(
          `room_types?id=eq.${encodeURIComponent(room.id)}`,
          {
            method: "PATCH",
            prefer: "return=minimal",
            body: JSON.stringify({ name: `__rename__${randomUUID()}` }),
          },
        );
      }
    }
  } catch {
    error("The room type names could not be updated. Try again.");
  }

  try {
    await supabaseAuthenticatedRest(
      `properties?id=eq.${encodeURIComponent(
        propertyId,
      )}&provider_id=eq.${encodeURIComponent(provider.id)}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          university_id: universityId,
          name,
          description,
          area,
          distance_label: distanceLabel || null,
        }),
      },
    );
  } catch {
    error("We could not save the property details. Try again.");
  }

  try {
    for (const room of rooms) {
      if (room.id) {
        const existing = existingById.get(room.id);
        const availabilityChanged =
          !existing ||
          existing.total_count !== room.totalCount ||
          existing.available_count !== room.availableCount;

        await supabaseAuthenticatedRest(
          `room_types?id=eq.${encodeURIComponent(
            room.id,
          )}&property_id=eq.${encodeURIComponent(propertyId)}`,
          {
            method: "PATCH",
            prefer: "return=minimal",
            body: JSON.stringify({
              name: room.name,
              annual_rent: room.annualRent,
              capacity: room.capacity,
              total_count: room.totalCount,
              available_count: room.availableCount,
              ...(availabilityChanged
                ? { availability_updated_at: new Date().toISOString() }
                : {}),
            }),
          },
        );

        await replaceFees(room.id, room.fees);
      } else {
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
          throw new Error("The new room type could not be created.");
        }

        await replaceFees(roomTypeId, room.fees);
      }
    }
  } catch {
    error("We could not save one of the room types. Refresh and try again.");
  }

  try {
    await supabaseAuthenticatedRest(
      `property_amenities?property_id=eq.${encodeURIComponent(propertyId)}`,
      { method: "DELETE" },
    );

    if (amenityIds.length > 0) {
      await supabaseAuthenticatedRest("property_amenities", {
        method: "POST",
        prefer: "return=minimal",
        body: JSON.stringify(
          amenityIds.map((amenityId) => ({
            property_id: propertyId,
            amenity_id: amenityId,
          })),
        ),
      });
    }
  } catch {
    error("The property details and rooms were saved, but amenities could not be updated. Try again.");
  }

  revalidatePath("/list-property");
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath(editUrl(propertyId));
  redirect(editUrl(propertyId, "Property changes saved."));
}
