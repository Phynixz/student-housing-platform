import Image from "next/image";
import PassportInput from "./PassportInput";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { submitApplication } from "@/app/account/application/actions";
import { getCurrentAccount } from "@/lib/data/account";

export default async function Applications() {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") return null;
  const options = profile.university_id
    ? await supabaseSecretRest<
        { property: string; room_type: string; session: string; session_id: string; room_type_id: string }[]
      >(
        "application_options?select=property,room_type,session,session_id,room_type_id&university_id=eq." +
          profile.university_id +
          "&order=property.asc",
      )
    : [];
  const rows = await supabaseSecretRest<
    {
      id: string;
      status: string;
      feedback: string;
      properties: { name: string };
      room_types: { name: string };
      academic_sessions: { name: string };
      application_documents: { id: string; category: string; status: string; feedback: string | null }[];
    }[]
  >(
    "accommodation_applications?select=id,status,feedback,properties(name),room_types(name),academic_sessions(name),application_documents(id,category,status,feedback)&application_documents.superseded_at=is.null&student_id=eq." +
      user.id +
      "&order=submitted_at.desc",
  );
  return (
    <section className="grid gap-4 rounded border bg-white p-5 text-sm">
      <h2 className="text-lg font-bold">Accommodation applications</h2>
      <p>
        Applying requires a passport photograph. Add identity or enrolment evidence when requested. Files are
        private to you and authorized agency reviewers. Access is logged.
      </p>
      {options.length ? (
        <form action={submitApplication} className="grid gap-4">
          <select
            aria-label="Property, room type and session"
            required
            name="option"
            className="max-w-full rounded border p-2"
            defaultValue=""
          >
            <option value="">Select an option</option>
            {options.map((o) => (
              <option key={o.room_type_id + o.session_id} value={o.room_type_id + "/" + o.session_id}>
                {o.property} · {o.room_type} · {o.session}
              </option>
            ))}
          </select>
          <PassportInput />
          <ActionSubmitButton
            pendingText="Submitting..."
            className="justify-self-start rounded bg-[var(--forest)] px-4 py-2 text-white"
          >
            Submit application
          </ActionSubmitButton>
        </form>
      ) : (
        <p>Select an institution in your profile with an open session to see options.</p>
      )}
      {rows.map((row) => (
        <article id={"application-"+row.id} key={row.id} className="grid gap-2 border-t pt-3">
          <strong>
            {row.properties.name} · {row.room_types.name} · {row.academic_sessions.name}
          </strong>
          <p>
            {row.status.replaceAll("_", " ")} · {row.feedback}
          </p>
          {row.application_documents.map((file) => (
            <div key={file.id} className="flex flex-wrap items-center gap-3 rounded border p-3">
              {file.category === "passport_photo" && (
                <Image
                  unoptimized
                  width={100}
                  height={125}
                  className="h-32 w-24 object-contain"
                  alt="Submitted passport photograph"
                  src={"/account/application/file?id=" + file.id}
                />
              )}
              <div>
                <a
                  className="font-semibold underline"
                  href={"/account/application/file?id=" + file.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  View {file.category.replaceAll("_", " ")}
                </a>
                <p className="capitalize">{file.status.replaceAll("_", " ")}</p>
                {file.feedback && <p>{file.feedback}</p>}
              </div>
            </div>
          ))}
          {["submitted", "changes_requested"].includes(row.status) && (
            <>
              <details>
                <summary className="cursor-pointer font-semibold">
                  Upload or replace passport photograph
                </summary>
                <form action={submitApplication} className="mt-3 grid gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="category" value="passport_photo" />
                  <PassportInput />
                  <ActionSubmitButton
                    className="justify-self-start rounded bg-[var(--forest)] px-4 py-2 text-white"
                    pendingText="Uploading..."
                  >
                    Save photograph
                  </ActionSubmitButton>
                </form>
              </details>
              <details>
                <summary className="cursor-pointer font-semibold">Add or replace requested evidence</summary>
                <form action={submitApplication} className="mt-3 grid gap-2">
                  <input type="hidden" name="id" value={row.id} />
                  <label>
                    Document{" "}
                    <select name="category" className="rounded border p-2">
                      <option value="enrolment">Admission letter</option>
                      <option value="identity">Student ID</option>
                    </select>
                  </label>
                  <label>
                    PDF, JPEG, PNG or WebP up to 900 KB
                    <input
                      type="file"
                      required
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      name="file"
                      className="block max-w-full"
                    />
                  </label>
                  <ActionSubmitButton
                    className="justify-self-start rounded bg-[var(--forest)] px-4 py-2 text-white"
                    pendingText="Uploading..."
                  >
                    Submit evidence
                  </ActionSubmitButton>
                </form>
              </details>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
