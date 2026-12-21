import { adminRest } from "@/lib/admin/rest";
import { requireAdmin } from "@/lib/data/admin";
import { registerAgencyProperty } from "@/app/admin/properties/portal-actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";

const field = "mt-1 block w-full rounded-lg border bg-white p-2.5";
export default async function AgencyIntake() {
  await requireAdmin("/admin/properties");
  const [providers, schools] = await Promise.all([
    adminRest<{ id: string; display_name: string | null }[]>(
      "providers?select=id,display_name&verification_status=eq.verified&provider_type=in.(landlord,property_manager)&order=display_name",
    ),
    adminRest<{ id: string; name: string; city: string }[]>("universities?select=id,name,city&order=name"),
  ]);
  return (
    <details className="admin-card mt-4 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Register a property for a verified landlord</summary>
      <p className="my-3">
        The landlord will receive a draft to complete with the proposed rent, room information and
        photographs. The agency reviews the submission before publication.
      </p>
      {!providers.length || !schools.length ? (
        <p>Verify a landlord and add an institution to begin.</p>
      ) : (
        <form action={registerAgencyProperty} className="grid gap-4 md:grid-cols-2">
          <label>
            Landlord or manager
            <select required name="provider" className={field}>
              <option value="">Select a verified provider</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name || "Provider"} · {p.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Institution
            <select required name="university" className={field}>
              <option value="">Select institution</option>
              {schools.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.city}
                </option>
              ))}
            </select>
          </label>
          <label>
            Property name
            <input required name="name" minLength={3} maxLength={120} className={field} />
          </label>
          <label>
            Area
            <input required name="area" minLength={2} maxLength={160} className={field} />
          </label>
          <label>
            Description for landlord review
            <textarea name="description" maxLength={4000} className={field} />
          </label>
          <label>
            Internal registration reason
            <textarea name="reason" required minLength={5} maxLength={500} className={field} />
          </label>
          <ActionSubmitButton className="admin-row-action justify-self-start" pendingText="Registering…">
            Create landlord draft
          </ActionSubmitButton>
        </form>
      )}
    </details>
  );
}
