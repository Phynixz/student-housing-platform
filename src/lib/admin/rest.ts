import "server-only";
import { getAdminSession } from "@/lib/admin/admin-session";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";

// Call after the operation-specific permission check. Never forward browser headers.
export async function adminRest<T>(
  path: string,
  options: NonNullable<Parameters<typeof supabaseSecretRest>[1]> = {},
) {
  const staff = await getAdminSession();
  if (!staff) throw new Error("Staff session required.");
  const headers = new Headers(options.headers);
  headers.set("x-agency-actor", staff.email);
  return supabaseSecretRest<T>(path, { ...options, headers: Object.fromEntries(headers) });
}
