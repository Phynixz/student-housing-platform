import Link from "next/link";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { handlePropertyRequest, publishDocument } from "@/app/admin/properties/portal-actions";
import AdminRecordTable from "./AdminRecordTable";

type RequestRow = {
  id: string;
  property_id: string;
  booking_id: string | null;
  intervention_booking_id: string | null;
  properties: { name: string };
  kind: string;
  price_label: string | null;
  price_applications: { outcome: string } | null;
  details: string;
  amount_naira: number | null;
  effective_on: string | null;
  status: string;
  feedback: string | null;
  created_at: string;
  profiles: { full_name: string | null };
};
type Stay = { id: string; room_code: string; session: string; full_name: string; student_user_id: string };
export default async function PropertyOperations({ property }: { property?: string }) {
  const actor = await requireAdmin("/admin/properties");
  const rows = await supabaseSecretRest<RequestRow[]>(
    "portal_requests?select=id,property_id,booking_id,intervention_booking_id,properties(name),profiles(full_name),kind,price_label,price_applications(outcome),details,status,feedback,amount_naira,effective_on,created_at&order=created_at.desc" +
      (property ? "&property_id=eq." + property : "&status=eq.pending"),
  );
  const stays = property
    ? await supabaseSecretRest<Stay[]>(
        "stay_directory?select=id,room_code,session,full_name,student_user_id&confirmed=is.true&property_id=eq." +
          property,
      )
    : [];
  if (!property && !rows.length) return null;
  return (
    <section id="requests" className="admin-section">
      <h2>{property ? "Property requests" : "Pending property and stay requests"}</h2>
      <p className="admin-section-description">
        Decisions notify the requester. Approved prices take effect on the requested date in Lagos or
        immediately if due. Room transfers and listing changes still require agency action.
      </p>
      <AdminRecordTable
        label="Property requests"
        columns={["Property", "Request", "Received", "Status"]}
        searchLabel="Search property or request"
        empty="No requests."
        records={rows.map((row) => ({
          id: row.id,
          title: row.properties.name,
          searchable: [
            row.kind,
            row.intervention_booking_id,
            row.booking_id,
            row.properties.name,
            row.details,
          ].join(" "),
          cells: [
            row.properties.name,
            row.intervention_booking_id ? "Agency intervention" : row.kind.replaceAll("_", " "),
            row.created_at.slice(0, 10),
            row.status,
          ],
          detail: (
            <div className="grid gap-2 text-sm">
              <strong>{row.profiles.full_name}</strong>
              <p>{row.details}</p>
              {row.amount_naira !== null && (
                <p>
                  ₦{row.amount_naira.toLocaleString()} from {row.effective_on} ·{" "}
                  {row.price_label ?? "No target selected"} {row.price_applications?.outcome}
                </p>
              )}
              {row.intervention_booking_id && (
                <div className="break-words">
                  <p>
                    Reported booking {row.intervention_booking_id} ·{" "}
                    {stays.find((s) => s.id === row.intervention_booking_id)?.room_code}
                  </p>
                  {actor.role === "owner" && (
                    <Link
                      className="underline"
                      href={
                        "/admin/payments?propertyId=" +
                        row.property_id +
                        "&table.reservations.record=" +
                        row.intervention_booking_id +
                        "#holds"
                      }
                    >
                      Review booking and payment
                    </Link>
                  )}
                </div>
              )}
              {row.booking_id && (
                <p>
                  Booking {row.booking_id} · {stays.find((s) => s.id === row.booking_id)?.room_code}
                </p>
              )}
              {!property ? (
                <Link className="admin-row-action" href={"/admin/properties?property=" + row.property_id}>
                  Review at property
                </Link>
              ) : row.status === "pending" ? (
                <form action={handlePropertyRequest} className="grid gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="property" value={property} />
                  <label>
                    Reply
                    <textarea
                      required
                      name="feedback"
                      maxLength={1000}
                      className="block w-full rounded border p-2"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button className="admin-row-action" name="status" value="approved">
                      Approve request
                    </button>
                    <button className="admin-row-action" name="status" value="declined">
                      Decline
                    </button>
                  </div>
                </form>
              ) : (
                <p>{row.feedback}</p>
              )}
            </div>
          ),
        }))}
      />
      {property && (
        <details className="admin-card mt-5 p-4">
          <summary className="cursor-pointer font-bold">Publish an agency document</summary>
          <form action={publishDocument} className="mt-3 grid gap-3 text-sm">
            <input type="hidden" name="property" value={property} />
            <label>
              Recipient
              <select name="recipient" required defaultValue="" className="block w-full rounded border p-2">
                <option value="">Choose recipient</option>
                <option value="provider">Property provider</option>
                {stays.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} · {s.room_code} · {s.session} · {s.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Document type
              <select name="category" className="block rounded border p-2">
                {["agreement", "inspection", "statement", "receipt", "check_in", "house_rules"].map((c) => (
                  <option key={c} value={c}>
                    {c.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Title
              <input name="title" required maxLength={120} className="block w-full rounded border p-2" />
            </label>
            <label>
              PDF up to 900 KB
              <input name="file" type="file" accept="application/pdf" required className="block max-w-full" />
            </label>
            <label>
              <input type="checkbox" name="confirm" required /> I verified the recipient and removed private
              student evidence.
            </label>
            <button className="admin-row-action justify-self-start">Publish PDF</button>
          </form>
        </details>
      )}
    </section>
  );
}
