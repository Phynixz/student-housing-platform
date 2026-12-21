import Link from "next/link";
import { requestChange } from "@/app/portal-actions";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

export default async function PropertyOversight({ id }: { id: string }) {
  const { provider, user } = await requireLandlord();
  const owned = await supabaseSecretRest<unknown[]>(
    "properties?select=id&provider_id=eq." + provider.id + "&id=eq." + encodeURIComponent(id),
  );
  if (!owned.length) return null;
  const scope = "&property_id=eq." + encodeURIComponent(id);
  const [types, rooms, people, changes, repairs] = await Promise.all([
    supabaseSecretRest<
      {
        id: string;
        name: string;
        annual_rent: number;
        property_fees: { id: string; label: string; amount: number }[];
      }[]
    >("room_types?select=id,name,annual_rent,property_fees(id,label,amount)&order=name" + scope),
    supabaseSecretRest<
      {
        room_code: string;
        operational_status: string;
        session: string;
        held: number;
        occupied: number;
        max_occupancy: number;
      }[]
    >(
      "landlord_room_sessions?select=room_code,operational_status,session,held,occupied,max_occupancy&provider_id=eq." +
        provider.id +
        scope +
        "&order=session.desc,room_code.asc",
    ),
    supabaseSecretRest<
      {
        id: string;
        full_name: string;
        room_code: string;
        session: string;
        session_starts_on: string;
        session_ends_on: string;
      }[]
    >(
      "stay_directory?select=id,full_name,room_code,session,session_starts_on,session_ends_on&confirmed=is.true" +
        scope +
        "&order=session_starts_on.desc,room_code.asc",
    ),
    supabaseSecretRest<
      {
        id: string;
        kind: string;
        price_label: string | null;
        price_applications: { outcome: string } | null;
        status: string;
        feedback: string;
        details: string;
        amount_naira: number | null;
        effective_on: string | null;
      }[]
    >(
      "portal_requests?select=id,kind,price_label,price_applications(outcome),status,feedback,details,amount_naira,effective_on&requester=eq." +
        user.id +
        scope +
        "&order=created_at.desc",
    ),
    supabaseSecretRest<
      { room_code: string; status: string; progress: string; approved_cost_naira: number | null }[]
    >(
      "property_repairs?select=room_code,status,progress,approved_cost_naira" +
        scope +
        "&order=created_at.desc",
    ),
  ]);
  return (
    <section id="oversight" className="grid min-w-0 gap-4 rounded-2xl border bg-white p-5 text-sm">
      <h2 className="text-lg font-bold">Room oversight and agency requests</h2>
      <details>
        <summary className="cursor-pointer font-semibold">Verified rooms and occupancy</summary>
        {rooms.length ? (
          <div className="mt-2 overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  {["Room", "Session", "Status", "Capacity", "Held", "Occupied"].map((name) => (
                    <th key={name} className="p-2">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rooms.map((r, i) => (
                  <tr key={i} className="border-t">
                    {[
                      r.room_code,
                      r.session ?? "No session",
                      r.operational_status,
                      r.max_occupancy,
                      r.held,
                      r.occupied,
                    ].map((v, j) => (
                      <td className="p-2" key={j}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No verified rooms yet.</p>
        )}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">Confirmed occupants</summary>
        {people.length ? (
          people.map((p) => (
            <p key={p.id} id={"occupant-" + p.id} className="mt-2">
              {p.full_name} · Room {p.room_code} · {p.session} · {p.session_starts_on} to {p.session_ends_on}
            </p>
          ))
        ) : (
          <p>No confirmed occupants.</p>
        )}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">Maintenance and approved costs</summary>
        {repairs.length ? (
          repairs.map((r, i) => (
            <p key={i} className="mt-2">
              Room {r.room_code} · {r.status.replaceAll("_", " ")} · {r.progress || "Awaiting assessment"} ·{" "}
              {r.approved_cost_naira === null
                ? "No cost recorded"
                : "₦" + r.approved_cost_naira.toLocaleString()}
            </p>
          ))
        ) : (
          <p>No work recorded.</p>
        )}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">
          Report a problem or request agency intervention
        </summary>
        <form action={requestChange} className="mt-3 grid gap-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value="correction" />
          <label>
            Property or confirmed booking
            <select name="intervention" className="block w-full min-w-0 rounded border p-2">
              <option value="">General property issue</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.room_code} · {p.full_name} · {p.session}
                </option>
              ))}
            </select>
          </label>
          <label>
            Describe the issue and the help needed
            <textarea
              name="details"
              minLength={5}
              maxLength={1500}
              className="block w-full rounded border p-2"
              required
            />
          </label>
          <p>The agency will respond below. Sending a report leaves the booking unchanged.</p>
          <button className="justify-self-start rounded bg-[var(--portal-navy)] px-4 py-2 text-white">
            Request agency help
          </button>
        </form>
      </details>
      {[false, true].map((pricing) => (
        <details key={String(pricing)}>
          <summary className="cursor-pointer font-semibold">
            {pricing ? "Propose rent or fee changes" : "Report a correction or request a listing change"}
          </summary>
          <form className="mt-3 grid gap-3" action={requestChange}>
            <input type="hidden" name="id" value={id} />
            <label>
              Request{" "}
              <select className="block w-full rounded border p-2" name="kind" required>
                {pricing && <option value="">Select a room type or fee</option>}
                {(pricing
                  ? types.flatMap((type) => [
                      [
                        "rent/" + type.id,
                        type.name + " / Annual rent (NGN " + type.annual_rent.toLocaleString() + ")",
                      ],
                      ...type.property_fees.map((fee) => [
                        "fee/" + fee.id,
                        type.name + " / " + fee.label + " (NGN " + fee.amount.toLocaleString() + ")",
                      ]),
                    ])
                  : [
                      ["correction", "Correct listing information"],
                      ["pause", "Pause listing"],
                      ["archive", "Archive listing"],
                      ["display_name", "Change display name"],
                      ["media", "Replace listing photos"],
                    ]
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {pricing ? (
              <div className="flex flex-wrap gap-3">
                <label>
                  Amount (₦){" "}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="amount"
                    required
                    className="rounded border p-2"
                  />
                </label>
                <label>
                  Effective date{" "}
                  <input
                    name="date"
                    type="date"
                    min={new Date().toLocaleDateString("sv-SE", { timeZone: "Africa/Lagos" })}
                    required
                    className="rounded border p-2"
                  />
                </label>
              </div>
            ) : (
              <Link href={"/provider/properties/" + id + "/details"} className="underline">
                Submit replacement photos with a property update
              </Link>
            )}
            <label>
              {pricing
                ? "Reason for the price change"
                : "Describe the issue and room. Only the agency can change a booking."}
              <textarea
                name="details"
                required
                minLength={5}
                maxLength={1500}
                className="block w-full rounded border p-2"
              />
            </label>
            <button className="justify-self-start rounded bg-[var(--portal-navy)] px-4 py-2 text-white">
              Send for review
            </button>
          </form>
        </details>
      ))}
      {changes.map((r) => (
        <p key={r.id} id={"request-" + r.id} className="break-words border-t pt-2">
          <strong>
            {r.kind.replaceAll("_", " ")} · {r.status}
          </strong>{" "}
          {r.price_label} {r.price_applications?.outcome} {r.details}{" "}
          {r.amount_naira !== null && "₦" + r.amount_naira.toLocaleString() + " from " + r.effective_on}{" "}
          {r.feedback}
        </p>
      ))}
    </section>
  );
}
