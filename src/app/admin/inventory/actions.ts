"use server";

import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

type RedirectKind = "message" | "error";
type InventorySection = "sessions" | "rooms";

interface DatabaseError {
  code?: string;
  message?: string;
  details?: string;
}

function inventoryRedirect(
  kind: RedirectKind,
  message: string,
  section: InventorySection,
): never {
  const query = new URLSearchParams({ [kind]: message, feedbackSection: section });
  redirect(`/admin/inventory?${query.toString()}#action-feedback`);
}

function textField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function repeatedTextFields(formData: FormData, name: string) {
  return formData
    .getAll(name)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
}

function occupancyCapacity(formData: FormData) {
  const arrangement = textField(formData, "occupancyArrangement");
  const capacityText = textField(formData, "maxOccupancy");
  const capacity = Number(capacityText);

  if (
    !/^[1-9]\d*$/.test(capacityText) ||
    !Number.isSafeInteger(capacity) ||
    !(
      (arrangement === "private" && capacity === 1) ||
      (arrangement === "shared" && capacity >= 2)
    )
  ) {
    return null;
  }

  return { arrangement, capacity };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function readDatabaseError(error: unknown): DatabaseError {
  if (!(error instanceof Error)) return {};

  const bodyStart = error.message.indexOf("{");
  if (bodyStart < 0) return {};

  try {
    const parsed: unknown = JSON.parse(error.message.slice(bodyStart));
    if (typeof parsed !== "object" || parsed === null) return {};

    const candidate = parsed as Record<string, unknown>;
    return {
      code: typeof candidate.code === "string" ? candidate.code : undefined,
      message:
        typeof candidate.message === "string" ? candidate.message : undefined,
      details:
        typeof candidate.details === "string" ? candidate.details : undefined,
    };
  } catch {
    return {};
  }
}

function databaseFailureMessage(error: unknown, fallback: string) {
  const databaseError = readDatabaseError(error);

  if (
    databaseError.code === "PGRST202" ||
    databaseError.code === "PGRST205"
  ) {
    return "The inventory database migration is not available in this Supabase environment.";
  }

  if (
    databaseError.code === "23505" &&
    databaseError.message?.includes("property_rooms_property_room_code_unique")
  ) {
    return "That room identifier is already registered for this property.";
  }

  if (
    databaseError.message ===
    "Academic session dates overlap another session for this institution."
  ) {
    return "Those dates overlap another session for the selected institution.";
  }

  if (
    databaseError.message ===
    "This inventory change would reduce room-type capacity below existing bookings."
  ) {
    return "This room cannot be taken out of service while bookings depend on its capacity.";
  }

  if (
    databaseError.message ===
    "A physical room with an active allocation cannot be taken out of service."
  ) {
    return "This room has an active allocation and cannot be taken out of service.";
  }

  if (
    databaseError.message ===
    "A room with an active or unresolved legacy booking cannot be taken out of service."
  ) {
    return "This room type has an active booking without a physical-room link. Resolve it before changing room status.";
  }

  if (
    databaseError.message ===
    "Room occupancy cannot change while an active booking claims one of its slots."
  ) {
    return "Room capacity cannot change while a booking holds one of its occupancy units.";
  }

  return fallback;
}

function reportActionFailure(
  error: unknown,
  logMessage: string,
  fallback: string,
  section: InventorySection,
): never {
  const databaseError = readDatabaseError(error);
  console.error(logMessage, { code: databaseError.code ?? "unknown" });
  inventoryRedirect(
    "error",
    databaseFailureMessage(error, fallback),
    section,
  );
}

export async function createInstitution(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const name = textField(formData, "institutionName");
  const city = textField(formData, "city");
  const state = textField(formData, "state");
  const slug = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  if (!name || name.length > 120 || !slug || !city || city.length > 120 || !state || state.length > 120) {
    inventoryRedirect("error", "Enter an institution name, city and state, each up to 120 characters.", "sessions");
  }

  try {
    await supabaseSecretRest("universities", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({ name, slug, city, state }),
    });
  } catch (error) {
    if (readDatabaseError(error).code === "23505") {
      inventoryRedirect("error", "An institution with this identifier already exists. Use a distinct name.", "sessions");
    }
    reportActionFailure(error, "Institution creation failed.", "The institution could not be saved. Check the entries and try again.", "sessions");
  }

  inventoryRedirect("message", "Institution added.", "sessions");
}

export async function createAcademicSession(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const universityId = textField(formData, "universityId");
  const name = textField(formData, "name");
  const startsOn = textField(formData, "startsOn");
  const endsOn = textField(formData, "endsOn");

  if (!isUuid(universityId)) {
    inventoryRedirect("error", "Choose an institution.", "sessions");
  }
  if (!name || name.length > 120) {
    inventoryRedirect(
      "error",
      "Enter a session name of 1 to 120 characters.",
      "sessions",
    );
  }
  if (!isCalendarDate(startsOn) || !isCalendarDate(endsOn)) {
    inventoryRedirect(
      "error",
      "Enter valid start and end dates.",
      "sessions",
    );
  }
  if (endsOn <= startsOn) {
    inventoryRedirect(
      "error",
      "The end date must be after the start date.",
      "sessions",
    );
  }

  try {
    await supabaseSecretRest<string>("rpc/create_academic_session", {
      method: "POST",
      body: JSON.stringify({
        p_university_id: universityId,
        p_name: name,
        p_starts_on: startsOn,
        p_ends_on: endsOn,
      }),
    });
  } catch (error) {
    reportActionFailure(
      error,
      "Academic session creation failed.",
      "The session could not be saved. Check the entries and try again.",
      "sessions",
    );
  }

  inventoryRedirect("message", "Academic session saved as a draft.", "sessions");
}

export async function setAcademicSessionStatus(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const sessionId = textField(formData, "sessionId");
  const status = textField(formData, "status");

  if (!isUuid(sessionId) || !["open", "closed"].includes(status)) {
    inventoryRedirect(
      "error",
      "Choose a valid session and status.",
      "sessions",
    );
  }

  try {
    await supabaseSecretRest("rpc/set_academic_session_status", {
      method: "POST",
      body: JSON.stringify({
        p_session_id: sessionId,
        p_status: status,
      }),
    });
  } catch (error) {
    reportActionFailure(
      error,
      "Academic session status update failed.",
      "The session status could not be updated. Refresh and try again.",
      "sessions",
    );
  }

  inventoryRedirect(
    "message",
    status === "open" ? "Academic session activated." : "Academic session deactivated.",
    "sessions",
  );
}

export async function registerPhysicalRoom(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const roomTypeId = textField(formData, "roomTypeId");
  const roomCode = textField(formData, "roomCode");
  const operationalStatus = textField(formData, "operationalStatus");
  const occupancy = occupancyCapacity(formData);
  const featureKeys = repeatedTextFields(formData, "featureKeys");

  if (!isUuid(roomTypeId)) {
    inventoryRedirect("error", "Choose a property room type.", "rooms");
  }
  if (!roomCode || roomCode.length > 80) {
    inventoryRedirect(
      "error",
      "Enter a room identifier of 1 to 80 characters.",
      "rooms",
    );
  }
  if (!["available", "maintenance", "inactive"].includes(operationalStatus)) {
    inventoryRedirect(
      "error",
      "Choose a valid room status.",
      "rooms",
    );
  }
  if (!occupancy) {
    inventoryRedirect(
      "error",
      "Private rooms require capacity 1; shared rooms require verified capacity of at least 2.",
      "rooms",
    );
  }

  try {
    await supabaseSecretRest<string>("rpc/register_verified_property_room", {
      method: "POST",
      body: JSON.stringify({
        p_room_type_id: roomTypeId,
        p_room_code: roomCode,
        p_operational_status: operationalStatus,
        p_occupancy_arrangement: occupancy.arrangement,
        p_max_occupancy: occupancy.capacity,
        p_feature_keys: featureKeys,
      }),
    });
  } catch (error) {
    reportActionFailure(
      error,
      "Physical room registration failed.",
      "The room could not be registered. Check the room type and try again.",
      "rooms",
    );
  }

  inventoryRedirect(
    "message",
    "Physical room registered with verified occupancy.",
    "rooms",
  );
}

export async function registerProposedRoomRange(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const submissionId = textField(formData, "submissionId");
  const roomTypeId = textField(formData, "roomTypeId");
  const indexText = textField(formData, "rangeIndex");
  const occupancy = occupancyCapacity(formData);
  const featureKeys = repeatedTextFields(formData, "featureKeys");
  if (!isUuid(submissionId) || !isUuid(roomTypeId) || !/^(?:0|[1-9]\d*)$/.test(indexText) ||
      Number(indexText) >= 20 || !occupancy || occupancy.capacity > 20) {
    inventoryRedirect("error", "Choose a proposed room range and confirm a capacity of at most 20 occupants.", "rooms");
  }

  let count: number;
  try {
    count = await supabaseSecretRest<number>("rpc/register_proposed_room_range", {
      method: "POST",
      body: JSON.stringify({
        p_submission_id: submissionId,
        p_range_index: Number(indexText),
        p_room_type_id: roomTypeId,
        p_occupancy_arrangement: occupancy.arrangement,
        p_max_occupancy: occupancy.capacity,
        p_feature_keys: featureKeys,
      }),
    });
  } catch (error) {
    reportActionFailure(error, "Proposed room range registration failed.",
      "The rooms could not be registered. Check the proposal, room type and existing room identifiers.", "rooms");
  }
  if (!Number.isSafeInteger(count) || count < 1 || count > 500) {
    inventoryRedirect("error", "Room registration could not be confirmed. Check the room register before trying again.", "rooms");
  }
  inventoryRedirect("message", `${count} verified physical rooms registered.`, "rooms");
}

export async function updatePhysicalRoomOccupancy(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const roomId = textField(formData, "roomId");
  const occupancy = occupancyCapacity(formData);
  const featureKeys = repeatedTextFields(formData, "featureKeys");

  if (!isUuid(roomId)) {
    inventoryRedirect("error", "Choose a registered physical room.", "rooms");
  }
  if (!occupancy) {
    inventoryRedirect(
      "error",
      "Private rooms require capacity 1; shared rooms require verified capacity of at least 2.",
      "rooms",
    );
  }

  try {
    await supabaseSecretRest("rpc/update_verified_property_room", {
      method: "POST",
      body: JSON.stringify({
        p_room_id: roomId,
        p_occupancy_arrangement: occupancy.arrangement,
        p_max_occupancy: occupancy.capacity,
        p_feature_keys: featureKeys,
      }),
    });
  } catch (error) {
    reportActionFailure(
      error,
      "Physical room occupancy update failed.",
      "The room occupancy could not be verified. Check the entries and try again.",
      "rooms",
    );
  }

  inventoryRedirect(
    "message",
    "Physical room occupancy and features saved.",
    "rooms",
  );
}

export async function setPhysicalRoomStatus(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const roomId = textField(formData, "roomId");
  const operationalStatus = textField(formData, "operationalStatus");

  if (
    !isUuid(roomId) ||
    !["available", "maintenance", "inactive"].includes(operationalStatus)
  ) {
    inventoryRedirect("error", "Choose a valid room and status.", "rooms");
  }

  try {
    await supabaseSecretRest("rpc/set_property_room_status", {
      method: "POST",
      body: JSON.stringify({
        p_room_id: roomId,
        p_operational_status: operationalStatus,
      }),
    });
  } catch (error) {
    reportActionFailure(
      error,
      "Physical room status update failed.",
      "The room status could not be updated. Refresh and try again.",
      "rooms",
    );
  }

  inventoryRedirect("message", "Physical room status updated.", "rooms");
}
