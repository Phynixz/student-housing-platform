import type { Reply } from "@/components/SupportThread";
import { canAccess, staffHome } from "@/lib/admin/permissions";
import "server-only";

import { redirect } from "next/navigation";

import { getAdminSession } from "@/lib/admin/admin-session";
import type { PropertyDetailsStatus } from "@/lib/data/property-details";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export interface AdminPropertyReport {
  id: string;
  reason: string;
  details: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  created_at: string;
  properties: {
    id: string;
    name: string;
    slug: string;
    area: string;
  } | null;
}

export interface AdminSupportRequest {
  id: string;
  contact_email: string;
  category: "account" | "property" | "inspection" | "payment" | "privacy" | "other";
  support_messages: Reply[];
  support_assignments: { staff: string } | null;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved" | "dismissed";
  created_at: string;
}

export type AdminSupportQueue =
  | { status: "available"; requests: AdminSupportRequest[] }
  | { status: "unavailable"; reason: "missing_live_table" };

export interface PendingProviderVerification {
  id: string;
  display_name: string | null;
  provider_type: "landlord" | "agent" | "property_manager";
  verification_status: "unverified" | "pending";
  created_at: string;
}

export interface AdminPropertyEvidenceRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  area: string;
  distance_label: string | null;
  publication_status: string;
  verification_status: string;
  created_at: string;
  updated_at: string;
  providers: {
    id: string;
    display_name: string | null;
    provider_type: "landlord" | "agent" | "property_manager";
    verification_status: "unverified" | "pending" | "verified" | "rejected";
  } | null;
  universities: {
    id: string;
    name: string;
  } | null;
  property_images: Array<{
    id: string;
    storage_path: string;
    alt_text: string;
    sort_order: number;
  }>;
  room_types: Array<{
    id: string;
    name?: string;
    annual_rent?: number;
    property_fees?: { id: string; label: string; amount: number; required: boolean }[];
  }>;
  property_amenities?: { amenities: { name: string; category: string } | null }[];
}

export type PendingPropertyReview = AdminPropertyEvidenceRecord & {
  publication_status: "pending_review";
  verification_status: "pending";
};

interface ListingDetailStatus {
  status: PropertyDetailsStatus;
  photo_paths: string[];
  photos_published_at: string | null;
}

const PROPERTY_EVIDENCE_SELECT =
  "id,name,slug,description,area,distance_label,publication_status,verification_status,created_at,updated_at,providers(id,display_name,provider_type,verification_status),universities(id,name),property_images(id,storage_path,alt_text,sort_order),room_types(id,name,annual_rent,property_fees(id,label,amount,required)),property_amenities(amenities(name,category))";

export async function requireAdmin(nextPath = "/admin/reviews") {
  const session = await getAdminSession();

  if (!session) {
    redirect(`/admin/sign-in?next=${encodeURIComponent(nextPath)}`);
  }
  if (!canAccess(session.role, nextPath)) {
    const { recordFailure } = await import("@/lib/admin/audit");
    await recordFailure(
      session.email,
      "access_denied",
      "workspace",
      nextPath.split("?")[0],
      "Role lacks permission",
    );
    redirect(staffHome(session.role));
  }
  return session;
}

export async function getAdminPropertyReports(propertyId?: string) {
  await requireAdmin("/admin/operations");

  return supabaseSecretRest<AdminPropertyReport[]>(
    "reports?status=in.(open,reviewing)&select=id,reason,details,status,created_at,properties(id,name,slug,area)&order=created_at.asc" +
      (propertyId ? "&property_id=eq." + encodeURIComponent(propertyId) : ""),
  );
}

export async function getAdminSupportRequests(): Promise<AdminSupportQueue> {
  await requireAdmin("/admin/operations");

  try {
    const requests = await supabaseSecretRest<AdminSupportRequest[]>(
      "support_requests?status=in.(open,in_progress)&select=id,contact_email,category,subject,message,status,created_at,support_messages(id,sender,message,created_at),support_assignments(staff)&support_messages.order=created_at.asc&order=updated_at.desc",
    );

    return { status: "available", requests };
  } catch (error) {
    if (error instanceof Error && /"code"\s*:\s*"PGRST205"/.test(error.message)) {
      return { status: "unavailable", reason: "missing_live_table" };
    }

    throw error;
  }
}

export async function getPendingProviderVerifications() {
  await requireAdmin();

  return supabaseSecretRest<PendingProviderVerification[]>(
    "providers?verification_status=in.(unverified,pending)&select=id,display_name,provider_type,verification_status,created_at&order=created_at.asc",
  );
}

export async function getPendingPropertyReviews() {
  await requireAdmin();

  return supabaseSecretRest<PendingPropertyReview[]>(
    "properties?publication_status=eq.pending_review&select=" +
      PROPERTY_EVIDENCE_SELECT +
      "&order=updated_at.asc",
  );
}

export async function getListingDetailStatuses(
  propertyIds: string[],
): Promise<Map<string, ListingDetailStatus | null>> {
  await requireAdmin();
  if (propertyIds.length === 0) return new Map();

  const rows = await supabaseSecretRest<
    Array<{
      id: string;
      property_detail_submissions: ListingDetailStatus[];
    }>
  >(
    "properties?id=in.(" +
      propertyIds.map(encodeURIComponent).join(",") +
      ")&select=id,property_detail_submissions(status,photo_paths,photos_published_at)" +
      "&property_detail_submissions.order=updated_at.desc,id.desc&property_detail_submissions.limit=1",
  );
  return new Map(rows.map((row) => [row.id, row.property_detail_submissions[0] ?? null]));
}

export async function getAdminPropertyEvidence(propertyId: string) {
  await requireAdmin("/admin/properties");
  const rows = await supabaseSecretRest<AdminPropertyEvidenceRecord[]>(
    "properties?id=eq." + encodeURIComponent(propertyId) + "&select=" + PROPERTY_EVIDENCE_SELECT + "&limit=1",
  );
  return rows[0] ?? null;
}

interface ListingActivity {
  id: string;
  action: string;
  notes: string | null;
  created_at: string;
  properties: { name: string } | null;
  providers: { display_name: string | null } | null;
}

export async function getRecentListingActivity() {
  const session = await requireAdmin("/admin/operations");
  if (!canAccess(session.role, "/admin/reviews")) return null;
  try {
    return await supabaseSecretRest<ListingActivity[]>(
      "verification_events?select=id,action,notes,created_at,properties(name),providers(display_name)&order=created_at.desc,id.desc&limit=20",
    );
  } catch (error) {
    console.error("Unable to load moderation history.", error);
    return null;
  }
}
