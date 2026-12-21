import "server-only";
import { getAdminSession } from "@/lib/admin/admin-session";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { auditHeaders, recordFailure } from "@/lib/admin/audit";

// Authenticate again at the write boundary. Never log request bodies or arbitrary server errors.
export async function adminRest<T>(
  path: string,
  options: NonNullable<Parameters<typeof supabaseSecretRest>[1]> & { reason?: string; auditId?: string } = {},
) {
  const staff = await getAdminSession();
  if (!staff) throw new Error("Staff session required.");
  const { reason, auditId, ...request } = options;
  const method = options.method?.toUpperCase() ?? "GET";
  const entity = path.split("?")[0].replace(/^rpc\//, "");
  const id = auditId ?? path.match(/[?&](?:id|provider_id)=eq\.([a-f0-9-]{36})/i)?.[1] ?? "unknown";
  const fail = () => recordFailure(staff.email, method.toLowerCase(), entity, id);
  try {
    const metadata =
      method === "GET" ? { "x-agency-actor": staff.email } : await auditHeaders(staff.email, reason);
    const result = await supabaseSecretRest<T>(path, {
      ...request,
      headers: { ...Object.fromEntries(new Headers(request.headers)), ...metadata },
    });
    if (result === false || (method === "PATCH" && Array.isArray(result) && !result.length)) await fail();
    return result;
  } catch (error) {
    if (method !== "GET") await fail();
    throw error;
  }
}
