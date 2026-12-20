"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/lib/data/account";
import { validateEvidence } from "@/lib/data/application-upload";
import {
  discardUnattachedEvidence,
  supabaseSecretRest,
  uploadApplicationDocument,
} from "@/lib/supabase/secret-rest";

function failure(reason: string): never {
  redirect("/account/application?error=" + encodeURIComponent(reason));
}
export async function submitApplication(form: FormData) {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") redirect("/account");
  const id = String(form.get("id") ?? "");
  const [type, session] = String(form.get("option") ?? "").split("/");
  const valid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const category = id ? String(form.get("category")) : "passport_photo";
  if (id ? !valid.test(id) : !valid.test(type) || !valid.test(session) || !profile.university_id)
    failure("Select a valid application or room option.");
  const file = form.get("file");
  if (!(file instanceof File) || !["passport_photo", "enrolment", "identity"].includes(category))
    failure("Choose a document.");
  const evidence = await validateEvidence(file, category === "passport_photo").catch(() => null);
  if (!evidence) failure("Check the file type, size and dimensions. Use a clear image up to 900 KB.");
  const path = user.id + "/" + randomUUID();
  const saved = await (async () => {
    await uploadApplicationDocument(path, evidence.mime, evidence.file);
    return supabaseSecretRest<boolean>("rpc/attach_application_file", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({
        p_student: user.id,
        p_application: id || null,
        p_type: id ? null : type,
        p_session: id ? null : session,
        p_category: category,
        p_path: path,
        p_mime: evidence.mime,
      }),
    });
  })().catch(() => null);
  if (saved === false) {
    await discardUnattachedEvidence(path).catch(() => undefined);
    failure("Check for an existing application, a closed session or a completed review.");
  }
  if (!saved) failure("We could not confirm your upload. Check the application before retrying.");
  redirect("/account/application?message=Submitted+for+review.");
}
