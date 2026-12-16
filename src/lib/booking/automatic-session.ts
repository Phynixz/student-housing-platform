import type { OpenAcademicSession } from "@/lib/data/academic-session-options";

export function selectAutomaticSession(
  sessions: OpenAcademicSession[],
  universityId: string,
  today = new Date().toISOString().slice(0, 10),
) {
  return sessions
    .filter((session) => session.university_id === universityId && session.ends_on > today)
    .sort((a, b) =>
      a.ends_on.localeCompare(b.ends_on) ||
      a.starts_on.localeCompare(b.starts_on) ||
      a.id.localeCompare(b.id),
    )[0] ?? null;
}
