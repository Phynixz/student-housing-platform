import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { propertyScope } from "@/components/admin/AdminPropertyScope";
import { decideApplication } from "./actions";

type Props = { searchParams: Promise<{ student?: string; error?: string; message?: string }> };
type Application = {
  id: string;
  status: string;
  submitted_at: string;
  feedback: string | null;
  profiles: { full_name: string; phone: string | null; universities: { name: string } | null };
  properties: { name: string };
  room_types: { name: string };
  academic_sessions: { name: string };
  application_documents: {
    id: string;
    category: string;
    status: string;
    feedback: string | null;
    created_at: string;
  }[];
};

async function Queue({ searchParams }: Props) {
  await requireAdmin("/admin/applications");
  const params = await searchParams;
  const student = propertyScope(params.student);
  const rows = await supabaseSecretRest<Application[]>(
    "accommodation_applications?select=id,status,submitted_at,feedback,profiles(full_name,phone,universities(name)),properties(name),room_types(name),academic_sessions(name),application_documents(id,category,status,feedback,created_at)&application_documents.superseded_at=is.null&order=submitted_at.desc" +
      (student ? "&student_id=eq." + student : ""),
  );
  return (
    <div className="admin-page">
      <AdminPageHeading title="Student applications">
        Review requests and provide feedback. Decisions do not reserve rooms or change payment eligibility.
        Every file access is logged.
      </AdminPageHeading>
      <AdminActionFeedback message={params.message} error={params.error} />
      {student && (
        <Link className="admin-row-action" href="/admin/applications">
          All students
        </Link>
      )}
      <AdminRecordTable
        label="Applications"
        columns={["Student", "Property", "Session", "Submitted", "Decision"]}
        searchLabel="Student or property"
        filters={["submitted", "changes_requested", "eligible", "ineligible"].map((value) => ({
          value,
          label: value.replaceAll("_", " "),
        }))}
        empty="No applications."
        records={rows.map((row) => ({
          id: row.id,
          title: row.profiles.full_name || "Student",
          status: row.status,
          searchable: [row.profiles.full_name, row.properties.name].join(" "),
          cells: [
            row.profiles.full_name,
            row.properties.name,
            row.academic_sessions.name,
            row.submitted_at.slice(0, 10),
            row.status.replaceAll("_", " "),
          ],
          detail: (
            <section className="grid gap-3 text-sm">
              <h3 className="font-bold">
                {row.properties.name} · {row.room_types.name}
              </h3>
              <p>
                {row.profiles.universities?.name} · {row.profiles.phone || "No phone on file"}
              </p>
              {row.feedback && <p>Latest feedback · {row.feedback}</p>}
              {row.application_documents.map((file) => (
                <div key={file.id} className="flex flex-wrap items-center gap-3">
                  {file.category === "passport_photo" && (
                    <Image
                      unoptimized
                      width={144}
                      height={180}
                      className="h-44 w-36 rounded border object-contain"
                      alt="Applicant passport photograph"
                      src={"/admin/applications/file?id=" + file.id}
                    />
                  )}
                  <strong>{file.status.replaceAll("_", " ")}</strong> {file.feedback}
                  {file.category.replaceAll("_", " ")} · {file.created_at.slice(0, 10)}
                  <a
                    className="admin-row-action"
                    target="_blank"
                    rel="noreferrer"
                    href={"/admin/applications/file?id=" + file.id}
                  >
                    View
                  </a>
                  <a className="admin-row-action" href={"/admin/applications/file?download=1&id=" + file.id}>
                    Download
                  </a>
                  {row.status === "submitted" && file.status === "pending_review" && (
                    <form action={decideApplication} className="grid w-full gap-2 rounded-lg border p-3">
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="version" value={row.submitted_at} />
                      <input type="hidden" name="file" value={file.id} />
                      <label>
                        Document review{" "}
                        <select className="rounded border p-2" name="status" defaultValue="" required>
                          <option value="">Choose</option>
                          <option value="approved">Approve document</option>
                          <option value="changes_requested">Request changes</option>
                          <option value="rejected">Reject document</option>
                        </select>
                      </label>
                      <label>
                        Feedback on this file
                        <textarea
                          className="block w-full rounded border p-2"
                          name="feedback"
                          maxLength={1000}
                          required
                        />
                      </label>
                      <button className="admin-row-action justify-self-start">Save document review</button>
                    </form>
                  )}
                </div>
              ))}
              {row.status === "submitted" && (
                <form action={decideApplication} className="grid gap-3">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="version" value={row.submitted_at} />
                  <label>
                    Application decision{" "}
                    <select required name="status" className="rounded border p-2" defaultValue="">
                      <option value="">Choose</option>
                      <option
                        value="eligible"
                        disabled={
                          !row.application_documents.some((file) => file.category === "passport_photo") ||
                          row.application_documents.some((file) => file.status !== "approved")
                        }
                      >
                        Approve application
                      </option>
                      <option value="changes_requested">Request evidence</option>
                      <option value="ineligible">Reject application</option>
                    </select>
                  </label>
                  <label>
                    Feedback for the student
                    <textarea
                      required
                      maxLength={1000}
                      name="feedback"
                      className="block w-full rounded border p-2"
                    />
                  </label>
                  <button className="admin-row-action justify-self-start">Record decision</button>
                </form>
              )}
            </section>
          ),
        }))}
      />
    </div>
  );
}
export default function Applications(props: Props) {
  return (
    <AdminWorkspaceNav current="applications">
      <Suspense fallback={<p>Loading applications...</p>}>
        <Queue {...props} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
