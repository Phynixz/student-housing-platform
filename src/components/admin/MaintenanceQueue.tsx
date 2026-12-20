import { handleCase } from "@/app/admin/operations/actions";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import AdminRecordTable from "./AdminRecordTable";
import { requireAdmin } from "@/lib/data/admin";

type Job = {
  id: string;
  issue: string;
  assigned_to: string | null;
  progress: string | null;
  status: string;
  property: string;
  room_code: string;
};
export default async function MaintenanceQueue() {
  await requireAdmin("/admin/operations");
  const jobs = await supabaseSecretRest<Job[]>(
    "agency_maintenance?select=id,issue,status,assigned_to,progress,property,room_code&order=created_at.desc",
  );
  const steps: Record<string, string> = {
    reported: "Record assessment",
    assessed: "Start work",
    in_progress: "Mark completed",
  };
  return (
    <section id="maintenance" className="admin-section">
      <h2>Maintenance</h2>
      <AdminRecordTable
        label="Maintenance"
        searchLabel="Search issue or assignee"
        columns={["Issue", "Assigned to", "Status", "Latest update"]}
        empty="No maintenance requests."
        records={jobs.map((job) => ({
          id: job.id,
          title: job.issue,
          searchable: [job.issue, job.assigned_to, job.property, job.room_code].join(" "),
          cells: [
            job.issue,
            job.assigned_to || "Unassigned",
            job.status.replaceAll("_", " "),
            job.progress || "Awaiting assessment",
          ],
          detail: (
            <div>
              <p>{job.issue}</p>
              <p>
                Location · {job.property} / {job.room_code}
              </p>
              {steps[job.status] && (
                <form className="mt-3 grid gap-2" action={handleCase}>
                  <input type="hidden" name="id" value={job.id} />
                  <input type="hidden" name="previous" value={job.status} />
                  <input type="hidden" name="action" value="maintenance" />
                  <label>
                    Assigned staff or contractor
                    <input
                      required
                      className="block rounded border p-2"
                      name="staff"
                      maxLength={120}
                      defaultValue={job.assigned_to ?? ""}
                    />
                  </label>
                  <label>
                    Update visible to tenant and landlord
                    <textarea
                      required
                      className="block w-full rounded border p-2"
                      name="message"
                      maxLength={1000}
                    />
                  </label>
                  <label>
                    Previously approved cost (₦, optional)
                    <input
                      className="block rounded border p-2"
                      name="approvedCost"
                      type="number"
                      min="0"
                      step="0.01"
                    />
                  </label>
                  <button className="admin-row-action justify-self-start">{steps[job.status]}</button>
                </form>
              )}
            </div>
          ),
        }))}
      />
    </section>
  );
}
