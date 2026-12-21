import CheckInForm from "./CheckInForm";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import AdminRecordTable from "./AdminRecordTable";
import HoldMonitor from "./HoldMonitor";

type Hold = {
  id: string;
  property: string;
  session: string;
  room_code: string;
  stage: string;
  attempts: number;
  retries: number;
  retry_history: { at: string; reference: string; status: string }[] | null;
  hold_expires_at: string;
  history: { at: string; reference: string; status: string }[] | null;
};

export default async function ReservationQueue({ propertyId }: { propertyId?: string }) {
  await requireAdmin("/admin/payments");
  const filter = propertyId ? "&property_id=eq." + propertyId : "";
  const [active, history] = await Promise.all(
    [
      "stage=in.(held,overdue,payment_pending,paid_awaiting_allocation,reconciliation_required)&order=hold_expires_at.asc",
      "stage=not.in.(held,overdue,payment_pending,paid_awaiting_allocation,reconciliation_required)&order=hold_expires_at.desc",
    ].map((query) => supabaseSecretRest<Hold[]>("agency_holds?" + query + filter + "&limit=500")),
  );
  const rows = [...active, ...history];
  const dates = await supabaseSecretRest<{ booking_id: string; check_in: string; revision: number }[]>(
    "confirmed_booking_dates?select=booking_id,check_in,revision&order=revision.desc&limit=1000",
  );
  const byBooking = new Map(dates.map((d) => [d.booking_id, d]));
  return (
    <section id="holds" className="admin-section">
      <h2>Reservations and holds</h2>
      <p className="admin-section-description">
        Up to 500 active reservations and 500 recent outcomes. Refreshes every minute while visible. Overdue
        means an uninitiated hold passed its deadline. Pending payments remain protected.
      </p>
      <HoldMonitor />
      <AdminRecordTable
        label="Reservations"
        columns={["Property / room", "Session", "Hold deadline (Lagos)", "Stage", "Checkouts / retries"]}
        searchLabel="Property, room, booking ID or checkout reference"
        empty="No matching reservations."
        filters={[...new Set(rows.map((row) => row.stage))].map((value) => ({
          value,
          label: value.replaceAll("_", " "),
        }))}
        records={rows.map((row) => ({
          id: row.id,
          status: row.stage,
          title: row.property,
          searchable: [
            row.property,
            row.room_code,
            row.id,
            ...(row.history ?? []).map((h) => h.reference),
          ].join(" "),
          cells: [
            row.property + " / " + row.room_code,
            row.session,
            new Date(row.hold_expires_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }),
            row.stage.replaceAll("_", " "),
            row.attempts + " / " + row.retries,
          ],
          detail: (
            <div>
              <p>Booking {row.id}</p>
              {["allocated", "paid_awaiting_allocation"].includes(row.stage) && (
                <CheckInForm
                  booking={row.id}
                  date={byBooking.get(row.id)?.check_in}
                  revision={byBooking.get(row.id)?.revision}
                />
              )}
              {row.retry_history?.map((event, i) => (
                <p key={i}>
                  Retry · {event.at} · {event.status}
                </p>
              ))}
              {row.history?.map((h) => (
                <p key={h.reference}>
                  {h.at} · {h.reference} · {h.status}
                </p>
              )) ?? "Checkout never started."}
            </div>
          ),
        }))}
      />
    </section>
  );
}
