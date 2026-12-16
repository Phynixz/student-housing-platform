import type { Tables } from "@/types/database";
import { supabasePublicRest } from "@/lib/supabase/public-rest";

export type University = Tables<"universities">;

export async function getUniversities(): Promise<University[]> {
  return supabasePublicRest<University[]>(
    "universities?select=*&order=name.asc",
    {
      cache: "no-store",
    },
  );
}

export async function getUniversityBySlug(
  slug: string,
): Promise<University | null> {
  const rows = await supabasePublicRest<University[]>(
    `universities?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`,
    {
      cache: "no-store",
    },
  );

  return rows[0] ?? null;
}
