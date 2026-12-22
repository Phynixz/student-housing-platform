"use server";

import { adminRest as supabaseSecretRest } from "@/lib/admin/rest";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/data/admin";


type RedirectKind = "message" | "error";
type InventorySection = "sessions" | "rooms" | "institutions";

interface DatabaseError {
  code?: string;
  message?: string;
  details?: string;
}

function inventoryRedirect(
  kind: RedirectKind,
  message: string,
  section: InventorySection,
  propertyId?: string,
): never {
  const query = new URLSearchParams({ [kind]: message, feedbackSection: section });
  if (section !== "rooms") query.set("view",section);
  if (propertyId && isUuid(propertyId)) query.set("propertyId", propertyId);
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
    return "Inventory changes are temporarily unavailable. Please contact the platform team.";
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

  if (databaseError.message === "Academic session institution and dates cannot change after a booking references the session.") {
    return "This session has bookings, so its dates cannot be changed. Create a separate session instead.";
  }
  if (databaseError.message === "Academic session dates have changed. Refresh and try again.") {
    return "The dates changed since this page was opened. Refresh and try again.";
  }
  if (databaseError.message === "A room with booking history cannot be renamed.") return "This room has booking history and cannot be renamed.";
  if (databaseError.message === "That room name is already in use.") return "Another room at this property already has that name.";
  if (databaseError.message === "A room name is already registered for this property.") return "One or more room names are already registered. Check the list; no rooms were added.";
  if (databaseError.message === "The room name has changed. Refresh and try again.") return "The room name changed. Refresh and try again.";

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
  propertyId?: string,
): never {
  const databaseError = readDatabaseError(error);
  console.error(logMessage, { code: databaseError.code ?? "unknown" });
  inventoryRedirect(
    "error",
    databaseFailureMessage(error, fallback),
    section,
    propertyId,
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
    inventoryRedirect("error", "Enter an institution name, city and state, each up to 120 characters.", "institutions");
  }

  try {
    await supabaseSecretRest("universities", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({ name, slug, city, state }),
    });
  } catch (error) {
    if (readDatabaseError(error).code === "23505") {
      inventoryRedirect("error", "An institution with this identifier already exists. Use a distinct name.", "institutions");
    }
    reportActionFailure(error, "Institution creation failed.", "The institution could not be saved. Check the entries and try again.", "institutions");
  }

  inventoryRedirect("message", "Institution added.", "institutions");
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

export async function updateAcademicSessionDates(formData: FormData) {
  await requireAdmin("/admin/inventory");
  const sessionId = textField(formData, "sessionId");
  const startsOn = textField(formData, "startsOn");
  const endsOn = textField(formData, "endsOn");
  const expectedStartsOn = textField(formData, "expectedStartsOn");
  const expectedEndsOn = textField(formData, "expectedEndsOn");
  if (!isUuid(sessionId) || ![startsOn, endsOn, expectedStartsOn, expectedEndsOn].every(isCalendarDate) || endsOn <= startsOn) {
    inventoryRedirect("error", "Enter valid session dates. The end date must be after the start date.", "sessions");
  }
  try {
    const updated = await supabaseSecretRest<string>("rpc/update_academic_session_dates", {
      method: "POST", body: JSON.stringify({ p_session_id: sessionId, p_expected_starts_on: expectedStartsOn, p_expected_ends_on: expectedEndsOn, p_starts_on: startsOn, p_ends_on: endsOn }),
    });
    if (updated !== sessionId) throw new Error("Session update returned an unexpected result.");
  } catch (error) {
    reportActionFailure(error, "Academic session date update failed.", "The session dates could not be changed. Refresh and try again.", "sessions");
  }
  inventoryRedirect("message", "Session dates updated.", "sessions");
}

export async function setSessionAutomation(formData: FormData) {
  await requireAdmin("/admin/inventory");
  const sessionId = textField(formData, "sessionId");
  const automatic = textField(formData, "automatic");
  if (!isUuid(sessionId) || !["true", "false"].includes(automatic)) inventoryRedirect("error", "Choose a valid session and automation setting.", "sessions");
  try {
    const updated = await supabaseSecretRest<string>("rpc/set_academic_session_automation", {
      method: "POST", body: JSON.stringify({ p_session_id: sessionId, p_automatic: automatic === "true" }),
    });
    if (updated !== sessionId) throw new Error("Session automation update returned an unexpected result.");
  } catch (error) {
    reportActionFailure(error, "Academic session automation update failed.", "The session automation setting could not be changed.", "sessions");
  }
  inventoryRedirect("message", automatic === "true" ? "Automatic session updates enabled." : "Automatic session updates paused.", "sessions");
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
  const propertyId = textField(formData, "propertyId");
  const roomCode = textField(formData, "roomCode");
  const operationalStatus = textField(formData, "operationalStatus");
  const occupancy = occupancyCapacity(formData);
  const featureKeys = repeatedTextFields(formData, "featureKeys");

  if (!isUuid(roomTypeId)) {
    inventoryRedirect("error", "Choose a property room type.", "rooms", propertyId);
  }
  if (!roomCode || roomCode.length > 80) {
    inventoryRedirect(
      "error",
      "Enter a room identifier of 1 to 80 characters.",
      "rooms",
      propertyId,
    );
  }
  if (!["available", "maintenance", "inactive"].includes(operationalStatus)) {
    inventoryRedirect(
      "error",
      "Choose a valid room status.",
      "rooms",
      propertyId,
    );
  }
  if (!occupancy) {
    inventoryRedirect(
      "error",
      "Private rooms require capacity 1; shared rooms require verified capacity of at least 2.",
      "rooms",
      propertyId,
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
      propertyId,
    );
  }

  inventoryRedirect(
    "message",
    "Physical room registered with verified occupancy.",
    "rooms",
    propertyId,
  );
}

export async function renamePhysicalRoom(formData: FormData) {
  await requireAdmin("/admin/inventory");
  const roomId = textField(formData, "roomId");
  const propertyId = textField(formData, "propertyId");
  const expectedCode = textField(formData, "expectedCode");
  const roomCode = textField(formData, "roomCode");
  if (!isUuid(roomId) || !expectedCode || !roomCode || roomCode.length > 80) inventoryRedirect("error", "Enter a room name of up to 80 characters.", "rooms", propertyId);
  try {
    const updated = await supabaseSecretRest<string>("rpc/rename_property_room", {
      method: "POST", body: JSON.stringify({ p_room_id: roomId, p_expected_code: expectedCode, p_code: roomCode }),
    });
    if (updated !== roomId) throw new Error("Room rename returned an unexpected result.");
  } catch (error) {
    reportActionFailure(error, "Room rename failed.", "The room name could not be changed. Refresh and try again.", "rooms", propertyId);
  }
  inventoryRedirect("message", "Room name updated.", "rooms", propertyId);
}

export async function registerPhysicalRoomBatch(formData: FormData) {
  await requireAdmin("/admin/inventory");
  const propertyId = textField(formData, "propertyId");
  const roomTypeId = textField(formData, "roomTypeId");
  const codes = String(formData.get("roomCodes") ?? "").split(/\r?\n/).map((code) => code.trim()).filter(Boolean);
  const occupancy = occupancyCapacity(formData);
  const operationalStatus = textField(formData, "operationalStatus");
  if (!isUuid(roomTypeId) || codes.length < 1 || codes.length > 500 || codes.some((code) => code.length > 80) ||
      new Set(codes.map((code) => code.toLowerCase())).size !== codes.length || !occupancy || occupancy.capacity > 20 ||
      !["available", "maintenance", "inactive"].includes(operationalStatus)) {
    inventoryRedirect("error", "Choose a room type, enter up to 500 unique room names and confirm their capacity.", "rooms", propertyId);
  }
  let count: number;
  try {
    count = await supabaseSecretRest<number>("rpc/register_verified_room_batch", {
      method: "POST", body: JSON.stringify({ p_room_type_id: roomTypeId, p_room_codes: codes, p_operational_status: operationalStatus,
        p_occupancy_arrangement: occupancy.arrangement, p_max_occupancy: occupancy.capacity, p_feature_keys: repeatedTextFields(formData, "featureKeys") }),
    });
  } catch (error) {
    reportActionFailure(error, "Room batch registration failed.", "The rooms could not be registered. Check the list and try again.", "rooms", propertyId);
  }
  if (count !== codes.length) inventoryRedirect("error", "Room registration could not be confirmed. Check the room register before retrying.", "rooms", propertyId);
  inventoryRedirect("message", `${count} ${count === 1 ? "room" : "rooms"} registered.`, "rooms", propertyId);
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
  const propertyId = textField(formData, "propertyId");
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
      propertyId,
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
      propertyId,
    );
  }

  inventoryRedirect(
    "message",
    "Physical room occupancy and features saved.",
    "rooms",
    propertyId,
  );
}

export async function setPhysicalRoomStatus(formData: FormData) {
  await requireAdmin("/admin/inventory");

  const roomId = textField(formData, "roomId");
  const propertyId = textField(formData, "propertyId");
  const operationalStatus = textField(formData, "operationalStatus");

  if (
    !isUuid(roomId) ||
    !["available", "maintenance", "inactive"].includes(operationalStatus)
  ) {
    inventoryRedirect("error", "Choose a valid room and status.", "rooms", propertyId);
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
      propertyId,
    );
  }

  inventoryRedirect("message", "Physical room status updated.", "rooms", propertyId);
}

export async function updateInstitution(form:FormData) {
 await requireAdmin("/admin/inventory");
 const id=textField(form,"id"),reason=textField(form,"reason");
 const name=textField(form,"name"),city=textField(form,"city"),state=textField(form,"state");
 if(!isUuid(id)||reason.length<5||reason.length>500||[name,city,state].some(v=>!v||v.length>120))
 inventoryRedirect("error","Check the institution and change reason.","institutions");
 const saved=await supabaseSecretRest<string>("rpc/update_institution",{method:"POST",reason,auditId:id,body:JSON.stringify({
 p_id:id,p_name:name,p_city:city,p_state:state,p_previous:{name:form.get("oldName"),city:form.get("oldCity"),state:form.get("oldState")}
 })}).catch(()=>null);
 if(saved!==id)inventoryRedirect("error","Check for duplicate names or a recent change to this institution.","institutions");
 inventoryRedirect("message","Institution updated. Existing listings and sessions remain linked.","institutions");
}
