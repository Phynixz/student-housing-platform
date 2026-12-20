import "server-only";
import { getPrivateStorageObject, supabaseSecretRest } from "@/lib/supabase/secret-rest";

export async function applicationFile(request: Request, actor: string, student = false) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const download = params.get("download") === "1";
  if (!/^[a-f0-9-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const [file] = await supabaseSecretRest<{ object_path: string; mime: string; bucket: string }[]>(
    "application_documents?id=eq." +
      id +
      "&select=object_path,mime,bucket,accommodation_applications!inner(student_id)" +
      (student ? "&accommodation_applications.student_id=eq." + actor : ""),
  );
  if (
    !file ||
    !["application_documents", "application-documents"].includes(file.bucket) ||
    !/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/i.test(file.object_path)
  )
    return new Response(null, { status: 404 });
  const object = await getPrivateStorageObject(file.bucket, file.object_path);
  if (!object.ok) return new Response(null, { status: 404 });
  await supabaseSecretRest("audit_events", {
    method: "POST",
    body: JSON.stringify({
      actor,
      entity: "application_documents",
      record_id: id,
      action: download ? "download" : "view",
    }),
  });
  const extension =
    file.mime === "application/pdf"
      ? "pdf"
      : file.mime === "image/png"
        ? "png"
        : file.mime === "image/webp"
          ? "webp"
          : "jpg";
  return new Response(object.body, {
    headers: {
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; frame-ancestors 'none'",
      "Content-Disposition": (download ? "attachment" : "inline") + '; filename="document.' + extension + '"',
    },
  });
}
