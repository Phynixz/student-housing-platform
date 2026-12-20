import "server-only";
import { requireAdmin } from "./admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

type Performance = {
  id: string;
  name: string;
  publication_status: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  inspections: number;
  active_reports: number;
  allocations: number;
};
type Occupancy = {
  property_id: string;
  session_id: string;
  session: string;
  property: string;
  total: number;
  held: number;
  occupied: number;
  unavailable: number;
  free: number;
};

async function all<T>(path: string) {
  const rows: T[] = [];
  for (;;) {
    const batch = await supabaseSecretRest<T[]>(path + "&limit=500&offset=" + rows.length);
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

export async function agencyReport(occupancy: boolean) {
  await requireAdmin("/admin/reports");
  if (occupancy) {
    const data = await all<Occupancy>("agency_occupancy?order=session_id.asc,property_id.asc");
    return {
      columns: ["Session", "Property", "Slots", "Held", "Occupied", "Unavailable", "Free"],
      rows: data.map((r) =>
        [r.session, r.property, r.total, r.held, r.occupied, r.unavailable, r.free].map(String),
      ),
    };
  }
  const data = await all<Performance>("agency_performance?order=name.asc,id.asc");
  return {
    columns: [
      "Property",
      "Publication",
      "Inspections",
      "Active reports",
      "Allocations",
      "Submitted UTC",
      "Review hours",
    ],
    rows: data.map((r) =>
      [
        r.name,
        r.publication_status,
        r.inspections,
        r.active_reports,
        r.allocations,
        r.submitted_at ?? "",
        r.submitted_at
          ? (
              (Date.parse(r.reviewed_at ?? new Date().toISOString()) - Date.parse(r.submitted_at)) /
              3600000
            ).toFixed(1)
          : "",
      ].map(String),
    ),
  };
}
