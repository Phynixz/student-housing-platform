import "server-only";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { requireAdmin } from "@/lib/data/admin";

export type DirectoryQuery = { q?: string; state?: string; page?: string; record?: string; tab?: string };

export async function directory<T extends { id: string }>(
  kind: "properties" | "clients" | "students",
  params: DirectoryQuery,
  select: string,
) {
  await requireAdmin(kind === "properties" ? "/admin/properties" : "/admin/clients");
  const page = Math.min(1000000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const state = typeof params.state === "string" ? params.state : "";
  const record = kind === "clients" && /^[a-f\d-]{36}$/i.test(params.record ?? "") ? params.record : null;
  const ids = await supabaseSecretRest<{ id: string }[]>("rpc/search_directory", {
    method: "POST",
    body: JSON.stringify({
      p_kind: kind,
      p_query: q,
      p_state: state,
      p_offset: (page - 1) * 12,
      p_record: record,
    }),
  });
  const table = kind === "properties" ? kind : kind === "students" ? "profiles" : "providers";
  const rows = ids.length
    ? await supabaseSecretRest<T[]>(
        table +
          "?select=" +
          select +
          "&id=in.(" +
          ids
            .slice(0, 12)
            .map((row) => row.id)
            .join(",") +
          ")" +
          (kind === "students" ? "&role=eq.student" : ""),
      )
    : [];
  return {
    rows: ids.slice(0, 12).flatMap(({ id }) => rows.filter((row) => row.id === id)),
    page,
    q,
    state,
    more: ids.length > 12,
  };
}
