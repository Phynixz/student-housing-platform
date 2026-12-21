import "server-only";

import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { formatCurrency, formatDate } from "@/lib/format";

export type PublicationStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "rejected"
  | "archived";

export type VerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected";

export type InspectionStatus =
  | "requested"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "declined";

export interface LandlordPropertyImage {
  id: string;
  storage_path: string;
  alt_text: string;
  sort_order: number;
}

export interface LandlordRoomType {
  id: string;
  name: string;
  annual_rent: number;
  capacity: number;
  total_count: number;
  occupied_count: number;
  available_count: number;
  availability_updated_at: string;
}

export interface LandlordProperty {
  id: string;
  name: string;
  slug: string;
  area: string;
  description: string;
  distance_label: string | null;
  publication_status: PublicationStatus;
  verification_status: VerificationStatus;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  universities: { name: string } | null;
  property_images: LandlordPropertyImage[];
  room_types: LandlordRoomType[];
  property_amenities: Array<{ amenities: { name: string } | null }>;
}

interface RawLandlordProperty
  extends Omit<LandlordProperty, "room_types"> {
  room_types: Array<Omit<LandlordRoomType, "annual_rent" | "occupied_count" | "total_count" | "available_count"> & {
    annual_rent: number | string;
  }>;
}

export interface LandlordPropertyOption {
  id: string;
  name: string;
  area: string;
  publication_status: PublicationStatus;
  verification_status: VerificationStatus;
  universities: { name: string } | null;
}

export interface LandlordPayment {
  id: string;
  status: string;
  amount_kobo: number;
  currency: string;
  reference: string;
  property_id: string;
  room_type_id: string;
  paid_at: string | null;
  verified_at: string | null;
  created_at: string;
  properties: { name: string; slug: string } | null;
  room_types: { name: string } | null;
}

export interface LandlordInspection {
  id: string;
  property_id: string;
  room_type_id: string | null;
  status: InspectionStatus;
  preferred_date: string;
  occupant_group_size: string;
  created_at: string;
  updated_at: string;
  properties: { id: string; name: string; slug: string } | null;
  room_types: { name: string } | null;
}

export interface LandlordVerificationEvent {
  id: string;
  property_id: string | null;
  action: string;
  notes: string | null;
  created_at: string;
}

export interface LandlordAssignment {
  property_id: string;
  agent_provider_id: string;
  created_at: string;
  providers: {
    id: string;
    display_name: string | null;
    provider_type: string;
    verification_status: VerificationStatus;
  } | null;
}

export interface LandlordWorkspace {
  properties: LandlordProperty[];
  payments: LandlordPayment[];
  inspections: LandlordInspection[];
  events: LandlordVerificationEvent[];
  assignments: LandlordAssignment[];
  warnings: string[];
}

const PROPERTY_SELECT =
  "id,name,slug,area,description,distance_label,publication_status,verification_status,created_at,updated_at,published_at,universities(name),property_images(id,storage_path,alt_text,sort_order),room_types(id,name,annual_rent,capacity,availability_updated_at),property_amenities(amenities(name))";

const PAYMENT_SELECT =
  "id,status,amount_kobo,currency,reference,property_id,room_type_id,paid_at,verified_at,created_at,properties(name,slug),room_types(name)";

const INSPECTION_SELECT =
  "id,property_id,room_type_id,status,preferred_date,occupant_group_size,created_at,updated_at,properties(id,name,slug),room_types(name)";

function propertyFilter(propertyIds: string[]) {
  return propertyIds
    .map((propertyId) => encodeURIComponent(propertyId))
    .join(",");
}

type RoomCounts = Pick<LandlordRoomType,"total_count"|"occupied_count"|"available_count"> & {room_type_id:string};

function normalizeProperty(row: RawLandlordProperty, inventory: Map<string,RoomCounts>): LandlordProperty {
  return {
    ...row,
    room_types: row.room_types.map((room) => ({
      ...room,
      annual_rent: Number(room.annual_rent),
      total_count: inventory.get(room.id)?.total_count ?? 0,
      occupied_count: inventory.get(room.id)?.occupied_count ?? 0,
      available_count: inventory.get(room.id)?.available_count ?? 0,
    })),
  };
}

export async function getLandlordProperties(providerId: string) {
  const rows = await supabaseAuthenticatedRest<RawLandlordProperty[]>(
    `properties?provider_id=eq.${encodeURIComponent(
      providerId,
    )}&select=${PROPERTY_SELECT}&order=name.asc&property_images.order=sort_order.asc&room_types.order=annual_rent.asc`,
  );

  const inventory = new Map<string,RoomCounts>();
  if (rows.length) {
    for (let offset = 0; ; offset += 250) {
      const page = await supabaseAuthenticatedRest<RoomCounts[]>(
        "rpc/own_room_inventory?order=room_type_id&limit=250&offset="+offset,
        {method:"POST",body:JSON.stringify({p_provider:providerId})},
      );
      for(const entry of page) inventory.set(entry.room_type_id,entry);
      if(page.length<250)break;
    }
  }
  return rows.map(row=>normalizeProperty(row,inventory));
}

export async function getLandlordPropertyOptions(providerId: string) {
  return supabaseAuthenticatedRest<LandlordPropertyOption[]>(
    `properties?provider_id=eq.${encodeURIComponent(
      providerId,
    )}&select=id,name,area,publication_status,verification_status,universities(name)&order=name.asc`,
  );
}

async function getLandlordPayments(providerId: string) {
  return supabaseAuthenticatedRest<LandlordPayment[]>(
    `accommodation_payments?provider_id=eq.${encodeURIComponent(
      providerId,
    )}&select=${PAYMENT_SELECT}&order=created_at.desc&limit=1000`,
  );
}

async function getLandlordInspections(propertyIds: string[]) {
  if (propertyIds.length === 0) {
    return [];
  }

  return supabaseAuthenticatedRest<LandlordInspection[]>(
    `inspection_requests?property_id=in.(${propertyFilter(
      propertyIds,
    )})&select=${INSPECTION_SELECT}&order=created_at.desc&limit=500`,
  );
}

async function getLandlordVerificationEvents(
  providerId: string,
  propertyIds: string[],
) {
  const filter =
    propertyIds.length > 0
      ? `or=(property_id.in.(${propertyFilter(
          propertyIds,
        )}),provider_id.eq.${encodeURIComponent(providerId)})`
      : `provider_id=eq.${encodeURIComponent(providerId)}`;

  return supabaseAuthenticatedRest<LandlordVerificationEvent[]>(
    `verification_events?${filter}&select=id,property_id,action,notes,created_at&order=created_at.desc&limit=200`,
  );
}

async function getLandlordAssignments(propertyIds: string[]) {
  if (propertyIds.length === 0) {
    return [];
  }

  return supabaseAuthenticatedRest<LandlordAssignment[]>(
    `property_agent_assignments?property_id=in.(${propertyFilter(
      propertyIds,
    )})&select=property_id,agent_provider_id,created_at,providers!property_agent_assignments_agent_provider_id_fkey(id,display_name,provider_type,verification_status)&order=created_at.desc&limit=200`,
  );
}

async function safeLoad<T>(
  label: string,
  promise: Promise<T>,
  fallback: T,
  warnings: string[],
) {
  try {
    return await promise;
  } catch {
    warnings.push(label);
    return fallback;
  }
}

export async function getLandlordWorkspace(
  providerId: string,
): Promise<LandlordWorkspace> {
  const warnings: string[] = [];
  const properties = await getLandlordProperties(providerId);
  const propertyIds = properties.map((property) => property.id);

  const [legacy, collections, inspections, events, assignments] = await Promise.all([
    safeLoad("payments", getLandlordPayments(providerId), [], warnings),
    safeLoad("room collections", supabaseAuthenticatedRest<LandlordPayment[]>("rpc/own_room_collections", {
      method: "POST", body: JSON.stringify({ p_provider: providerId }),
    }), [], warnings),
    safeLoad("inspections", getLandlordInspections(propertyIds), [], warnings),
    safeLoad(
      "verification activity",
      getLandlordVerificationEvents(providerId, propertyIds),
      [],
      warnings,
    ),
    safeLoad("agency assignments", getLandlordAssignments(propertyIds), [], warnings),
  ]);

  const payments = [...new Map([...legacy, ...collections].map(row => [row.reference, row])).values()]
    .sort((a,b) => b.created_at.localeCompare(a.created_at));
  return { properties, payments, inspections, events, assignments, warnings };
}

export function toPropertyOptions(
  properties: LandlordProperty[],
): LandlordPropertyOption[] {
  return properties.map((property) => ({
    id: property.id,
    name: property.name,
    area: property.area,
    publication_status: property.publication_status,
    verification_status: property.verification_status,
    universities: property.universities,
  }));
}

/**
 * Resolve an optional `?property=` scope against the landlord's own portfolio.
 * A property that is not owned by this provider is ignored rather than trusted.
 */
export function resolvePropertyScope(
  workspace: LandlordWorkspace,
  requestedPropertyId?: string | null,
) {
  if (!requestedPropertyId) {
    return null;
  }

  return (
    workspace.properties.find(
      (property) => property.id === requestedPropertyId,
    ) ?? null
  );
}

/**
 * Narrow a workspace to a single owned property. Returns the full workspace
 * when no scope is requested or the id does not belong to this provider.
 */
export function scopeLandlordWorkspace(
  workspace: LandlordWorkspace,
  propertyId?: string | null,
): LandlordWorkspace {
  if (!propertyId) {
    return workspace;
  }

  const property = workspace.properties.find((item) => item.id === propertyId);

  if (!property) {
    return workspace;
  }

  return {
    ...workspace,
    properties: [property],
    payments: workspace.payments.filter(
      (payment) => payment.property_id === propertyId,
    ),
    inspections: workspace.inspections.filter(
      (inspection) => inspection.property_id === propertyId,
    ),
    events: workspace.events.filter(
      (event) => event.property_id === propertyId,
    ),
    assignments: workspace.assignments.filter(
      (assignment) => assignment.property_id === propertyId,
    ),
  };
}

export interface PropertyMetrics {
  propertyId: string;
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  occupancyRate: number;
  roomTypeCount: number;
  rentFrom: number;
  rentTo: number;
  verifiedRevenue: number;
  pendingRevenue: number;
  verifiedPaymentCount: number;
  pendingPaymentCount: number;
  openInspections: number;
  completedInspections: number;
  totalInspections: number;
  lastActivityAt: string | null;
}

const PENDING_PAYMENT_STATUSES = new Set(["initialized", "pending"]);
const OPEN_INSPECTION_STATUSES = new Set(["requested", "confirmed"]);

export function buildPropertyMetrics(
  property: LandlordProperty,
  payments: LandlordPayment[],
  inspections: LandlordInspection[],
): PropertyMetrics {
  const propertyPayments = payments.filter(
    (payment) => payment.property_id === property.id,
  );
  const propertyInspections = inspections.filter(
    (inspection) => inspection.property_id === property.id,
  );

  const totalRooms = property.room_types.reduce(
    (total, room) => total + room.total_count,
    0,
  );
  const availableRooms = property.room_types.reduce(
    (total, room) => total + room.available_count,
    0,
  );
  const occupiedRooms = property.room_types.reduce((sum,room)=>sum+room.occupied_count,0);
  const rents = property.room_types.map((room) => room.annual_rent);

  let verifiedRevenue = 0;
  let pendingRevenue = 0;
  let verifiedPaymentCount = 0;
  let pendingPaymentCount = 0;

  for (const payment of propertyPayments) {
    const amount = Number(payment.amount_kobo) / 100;

    if (payment.status === "paid") {
      verifiedRevenue += amount;
      verifiedPaymentCount += 1;
    } else if (PENDING_PAYMENT_STATUSES.has(payment.status)) {
      pendingRevenue += amount;
      pendingPaymentCount += 1;
    }
  }

  const timestamps = [
    property.updated_at,
    ...propertyPayments.map(
      (payment) => payment.verified_at ?? payment.paid_at ?? payment.created_at,
    ),
    ...propertyInspections.map((inspection) => inspection.updated_at),
  ].filter((value): value is string => Boolean(value));

  return {
    propertyId: property.id,
    totalRooms,
    availableRooms,
    occupiedRooms,
    occupancyRate: totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0,
    roomTypeCount: property.room_types.length,
    rentFrom: rents.length > 0 ? Math.min(...rents) : 0,
    rentTo: rents.length > 0 ? Math.max(...rents) : 0,
    verifiedRevenue,
    pendingRevenue,
    verifiedPaymentCount,
    pendingPaymentCount,
    openInspections: propertyInspections.filter((inspection) =>
      OPEN_INSPECTION_STATUSES.has(inspection.status),
    ).length,
    completedInspections: propertyInspections.filter(
      (inspection) => inspection.status === "completed",
    ).length,
    totalInspections: propertyInspections.length,
    lastActivityAt:
      timestamps.length > 0
        ? timestamps.sort((a, b) => Date.parse(b) - Date.parse(a))[0]
        : null,
  };
}

export interface PortfolioMetrics {
  propertyCount: number;
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  occupancyRate: number;
  roomTypeCount: number;
  verifiedRevenue: number;
  pendingRevenue: number;
  verifiedPaymentCount: number;
  pendingPaymentCount: number;
  openInspections: number;
  completedInspections: number;
  perProperty: Array<{ property: LandlordProperty; metrics: PropertyMetrics }>;
}

export function buildPortfolioMetrics(
  properties: LandlordProperty[],
  payments: LandlordPayment[],
  inspections: LandlordInspection[],
): PortfolioMetrics {
  const perProperty = properties.map((property) => ({
    property,
    metrics: buildPropertyMetrics(property, payments, inspections),
  }));

  const sum = (pick: (metrics: PropertyMetrics) => number) =>
    perProperty.reduce((total, item) => total + pick(item.metrics), 0);

  const totalRooms = sum((metrics) => metrics.totalRooms);
  const availableRooms = sum((metrics) => metrics.availableRooms);
  const occupiedRooms = sum((metrics) => metrics.occupiedRooms);

  return {
    propertyCount: properties.length,
    totalRooms,
    availableRooms,
    occupiedRooms,
    occupancyRate:
      totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0,
    roomTypeCount: sum((metrics) => metrics.roomTypeCount),
    verifiedRevenue: sum((metrics) => metrics.verifiedRevenue),
    pendingRevenue: sum((metrics) => metrics.pendingRevenue),
    verifiedPaymentCount: sum((metrics) => metrics.verifiedPaymentCount),
    pendingPaymentCount: sum((metrics) => metrics.pendingPaymentCount),
    openInspections: sum((metrics) => metrics.openInspections),
    completedInspections: sum((metrics) => metrics.completedInspections),
    perProperty,
  };
}

export type ActivityKind = "inspection" | "payment" | "listing" | "assignment";
export type ActivityTone = "neutral" | "positive" | "warning" | "danger";

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  propertyId: string | null;
  propertyName: string;
  occurredAt: string;
  tone: ActivityTone;
}

const INSPECTION_COPY: Record<
  InspectionStatus,
  { title: string; tone: ActivityTone }
> = {
  requested: { title: "Inspection requested", tone: "neutral" },
  confirmed: { title: "Inspection confirmed", tone: "positive" },
  completed: { title: "Inspection completed", tone: "positive" },
  cancelled: { title: "Inspection cancelled", tone: "warning" },
  declined: { title: "Inspection declined", tone: "danger" },
};

const EVENT_COPY: Record<string, { title: string; tone: ActivityTone }> = {
  property_published: {
    title: "Property approved and published",
    tone: "positive",
  },
  property_rejected: {
    title: "Property returned for changes",
    tone: "danger",
  },
  provider_verified: { title: "Agency verified your account", tone: "positive" },
};

function humanizeAction(action: string) {
  const words = action.replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function buildActivityEvents(
  workspace: LandlordWorkspace,
  propertyId?: string,
): ActivityEvent[] {
  const propertyNames = new Map(
    workspace.properties.map((property) => [property.id, property.name]),
  );
  const events: ActivityEvent[] = [];

  for (const inspection of workspace.inspections) {
    if (propertyId && inspection.property_id !== propertyId) {
      continue;
    }

    const copy = INSPECTION_COPY[inspection.status];
    const occupants = inspection.occupant_group_size || "1";
    const roomName = inspection.room_types?.name ?? "Room type not set";

    events.push({
      id: `inspection-${inspection.id}`,
      kind: "inspection",
      title: copy.title,
      detail: `${roomName} · ${occupants} ${
        occupants === "1" ? "occupant" : "occupants"
      } · Preferred ${formatDate(inspection.preferred_date)}`,
      propertyId: inspection.property_id,
      propertyName:
        propertyNames.get(inspection.property_id) ??
        inspection.properties?.name ??
        "Property",
      occurredAt:
        inspection.status === "requested"
          ? inspection.created_at
          : inspection.updated_at,
      tone: copy.tone,
    });
  }

  for (const payment of workspace.payments) {
    if (propertyId && payment.property_id !== propertyId) {
      continue;
    }

    const isPaid = payment.status === "paid";
    const isPending = PENDING_PAYMENT_STATUSES.has(payment.status);
    const roomName = payment.room_types?.name ?? "Room type not set";

    events.push({
      id: `payment-${payment.id}`,
      kind: "payment",
      title: isPaid
        ? "Payment verified"
        : isPending
          ? "Payment started"
          : `Payment ${payment.status}`,
      detail: `${roomName} · ${formatCurrency(
        Number(payment.amount_kobo) / 100,
      )}`,
      propertyId: payment.property_id,
      propertyName:
        propertyNames.get(payment.property_id) ??
        payment.properties?.name ??
        "Property",
      occurredAt: isPaid
        ? payment.verified_at ?? payment.paid_at ?? payment.created_at
        : payment.created_at,
      tone: isPaid ? "positive" : isPending ? "warning" : "danger",
    });
  }

  for (const event of workspace.events) {
    if (propertyId && event.property_id !== propertyId) {
      continue;
    }

    const copy = EVENT_COPY[event.action] ?? {
      title: humanizeAction(event.action),
      tone: "neutral" as const,
    };
    const propertyName = event.property_id
      ? propertyNames.get(event.property_id) ?? "Property"
      : "Account";

    events.push({
      id: `event-${event.id}`,
      kind: "listing",
      title: copy.title,
      detail: event.notes?.trim() || propertyName,
      propertyId: event.property_id,
      propertyName,
      occurredAt: event.created_at,
      tone: copy.tone,
    });
  }

  for (const assignment of workspace.assignments) {
    if (propertyId && assignment.property_id !== propertyId) {
      continue;
    }

    events.push({
      id: `assignment-${assignment.property_id}-${assignment.agent_provider_id}`,
      kind: "assignment",
      title: "Agency contact assigned",
      detail: `${
        assignment.providers?.display_name ?? "Assigned agent"
      } · ${propertyNames.get(assignment.property_id) ?? "Property"}`,
      propertyId: assignment.property_id,
      propertyName: propertyNames.get(assignment.property_id) ?? "Property",
      occurredAt: assignment.created_at,
      tone: "neutral",
    });
  }

  return events.sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
}

export function countActivityByKind(events: ActivityEvent[]) {
  return {
    all: events.length,
    inspection: events.filter((event) => event.kind === "inspection").length,
    payment: events.filter((event) => event.kind === "payment").length,
    listing: events.filter((event) => event.kind === "listing").length,
    assignment: events.filter((event) => event.kind === "assignment").length,
  };
}

export interface PaymentReportRow {
  reference: string;
  property: string;
  roomType: string;
  amount: string;
  status: string;
  paidAt: string;
  verifiedAt: string;
  createdAt: string;
}

export function buildPaymentReport(
  workspace: LandlordWorkspace,
  propertyId?: string,
): PaymentReportRow[] {
  const propertyNames = new Map(
    workspace.properties.map((property) => [property.id, property.name]),
  );

  return workspace.payments
    .filter((payment) => !propertyId || payment.property_id === propertyId)
    .map((payment) => ({
      reference: payment.reference,
      property:
        propertyNames.get(payment.property_id) ??
        payment.properties?.name ??
        "Property",
      roomType: payment.room_types?.name ?? "Room type not set",
      amount: (Number(payment.amount_kobo) / 100).toFixed(2),
      status: payment.status,
      paidAt: payment.paid_at ? formatDate(payment.paid_at) : "",
      verifiedAt: payment.verified_at ? formatDate(payment.verified_at) : "",
      createdAt: formatDate(payment.created_at),
    }));
}

export interface OccupancyReportRow {
  property: string;
  university: string;
  area: string;
  roomType: string;
  annualRent: string;
  totalRooms: number;
  occupiedRooms: number;
  availableRooms: number;
  occupancyRate: string;
  availabilityUpdatedAt: string;
}

export function buildOccupancyReport(
  workspace: LandlordWorkspace,
  propertyId?: string,
): OccupancyReportRow[] {
  return workspace.properties
    .filter((property) => !propertyId || property.id === propertyId)
    .flatMap((property) =>
      property.room_types.map((room) => {
        const occupied = room.occupied_count;

        return {
          property: property.name,
          university: property.universities?.name ?? "",
          area: property.area,
          roomType: room.name,
          annualRent: room.annual_rent.toFixed(2),
          totalRooms: room.total_count,
          occupiedRooms: occupied,
          availableRooms: room.available_count,
          occupancyRate:
            room.total_count > 0
              ? `${Math.round((occupied / room.total_count) * 100)}%`
              : "0%",
          availabilityUpdatedAt: formatDate(room.availability_updated_at),
        };
      }),
    );
}
