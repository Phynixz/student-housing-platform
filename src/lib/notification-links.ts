import { canAccess, type StaffRole } from "@/lib/admin/permissions";
type Target = { topic: string | null; record_id: string | null; property_id: string | null };
export type Notice = Target & { id: number; message: string; read_at: string | null; created_at: string };
export type AgencyNotice = Target & {
  id: number;
  summary: string;
  queue: string;
  created_at: string;
  agency_acknowledgments: { staff: string }[];
};
const valid = (v: string | null) => (v && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v) ? v : null);
export function personalLink(n: Target, student: boolean) {
  const id = valid(n.record_id),
    property = valid(n.property_id);
  if (!id) return null;
  if (n.topic === "document") return "/api/agency-documents?id=" + id;
  if (n.topic === "confirmation") return student ? "/account/profile" : "/provider/settings";
  if (student) {
    switch (n.topic) {
      case "booking":
        return "/account/bookings#booking-" + id;
      case "cancellation":
        return "/account/cancellations#case-" + id;
      case "application":
        return "/account/application#application-" + id;
      case "inspection":
        return "/account/inspections#inspection-" + id;
      case "portal_request":
        return "/account/stays#request-" + id;
      default:
        return null;
    }
  }
  if (!property) return null;
  const home = "/provider/properties/" + property;
  switch (n.topic) {
    case "statement":
    case "payout":
      return "/provider/reports?property=" + property + "#settlement-" + id;
    case "details":
      return home + "/details";
    case "listing":
      return home;
    case "inspection":
      return "/provider/activity?property=" + property;
    case "occupancy":
      return home + "#oversight";
    case "occupant":
      return home + "#occupant-" + id;
    case "portal_request":
      return home + "#request-" + id;
    default:
      return null;
  }
}
export function agencyLink(
  n: Pick<AgencyNotice, "queue" | "record_id" | "topic" | "property_id">,
  role: StaffRole,
) {
  const path = "/admin/" + n.queue;
  if (!canAccess(role, path)) return null;
  const id = encodeURIComponent(n.record_id ?? "");
  const property = valid(n.property_id);
  const table = (key: string, extra = "") => path + "?table." + key + ".record=" + id + extra;
  switch (n.queue) {
    case "activity":
      return path + "?section=security&record=" + id + "#events";
    case "payments":
      if (n.topic === "ledger") return path + "/ledger?id=" + id;
      if (n.topic === "cancellation") return table("cancellation-requests", "#financial-review");
      if (n.topic === "financial_case") return table("financial-cases", "#financial-review");
      if (n.topic === "checkout") return table("room-payments-and-allocations", "#room-payments");
      return table("reservations", "#holds");
    case "reviews":
      return (
        path +
        "?queue=" +
        (n.topic === "property_detail_submissions"
          ? "property-details"
          : n.topic === "providers"
            ? "providers"
            : "properties") +
        "&record=" +
        id +
        (property ? "&propertyId=" + property : "")
      );
    case "operations":
      if (n.topic === "reports") return table("property-reports", "#reports");
      if (n.topic === "maintenance_requests") return table("maintenance", "#maintenance");
      return table("support-requests", "#support");
    case "applications":
      return table("applications");
    case "inspections":
      return table("open-requests", "&table.recent-history.record=" + id);
    case "properties":
      return table("property-requests", (property ? "&property=" + property : "") + "#requests");
    default:
      return null;
  }
}
