import { getAdminSession } from "@/lib/admin/admin-session";
import { PROPERTY_DETAIL_STAGING_BUCKET } from "@/lib/property-images";
import {
  getPrivateStorageObject,
  supabaseSecretRest,
} from "@/lib/supabase/secret-rest";

export async function GET(request: Request) {
  if (!(await getAdminSession())) {
    return new Response("Agency authentication required.", { status: 401 });
  }

  const url = new URL(request.url);
  const submissionId = url.searchParams.get("submissionId") ?? "";
  const path = url.searchParams.get("path") ?? "";
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(submissionId)) {
    return new Response("Invalid submission.", { status: 400 });
  }

  const rows = await supabaseSecretRest<Array<{ photo_paths: string[] }>>(
    `property_detail_submissions?id=eq.${encodeURIComponent(submissionId)}&or=(status.eq.pending_review,and(status.eq.approved,photos_published_at.is.null))&select=photo_paths&limit=1`,
  );
  if (!rows[0]?.photo_paths.includes(path)) {
    return new Response("Staged photo not found.", { status: 404 });
  }

  const response = await getPrivateStorageObject(PROPERTY_DETAIL_STAGING_BUCKET, path);
  if (!response.ok || !response.body) {
    return new Response("Staged photo could not be loaded.", { status: 502 });
  }
  return new Response(response.body, {
    headers: {
      "Content-Type": response.headers.get("Content-Type") ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
