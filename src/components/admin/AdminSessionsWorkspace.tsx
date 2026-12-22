"use client";

import { useMemo, useState } from "react";

import {
  createAcademicSession,
  setAcademicSessionStatus,
  setSessionAutomation,
  updateAcademicSessionDates,
} from "@/app/admin/inventory/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { annualSessionWouldOverlap } from "@/lib/booking/automatic-session";

interface SessionItem {
  id: string;
  university_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: string;
  automatic?: boolean;
}

interface UniversityItem {
  id: string;
  name: string;
  city: string;
}

interface AdminSessionsWorkspaceProps {
  sessions: SessionItem[];
  universities: UniversityItem[];
  fieldClassName: string;
  buttonClassName: string;
}

const statusStyles: Record<string, string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-700",
  open: "border-emerald-200 bg-emerald-50 text-emerald-800",
  closed: "border-amber-200 bg-amber-50 text-amber-900",
  archived: "border-stone-200 bg-stone-100 text-stone-700",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function durationDays(startsOn: string, endsOn: string) {
  const start = Date.parse(`${startsOn}T00:00:00Z`);
  const end = Date.parse(`${endsOn}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return Math.round((end - start) / 86_400_000);
}

export default function AdminSessionsWorkspace({
  sessions,
  universities,
  fieldClassName,
  buttonClassName,
}: AdminSessionsWorkspaceProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [universityFilter, setUniversityFilter] = useState("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  // Create-session form state for live calendar & overlap guidance
  const [selectedUniId, setSelectedUniId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");

  const universityById = useMemo(
    () => new Map(universities.map((u) => [u.id, u])),
    [universities],
  );

  const counts = useMemo(() => {
    let open = 0;
    let draft = 0;
    let closed = 0;
    let automated = 0;
    for (const s of sessions) {
      if (s.status === "open") open++;
      else if (s.status === "draft") draft++;
      else if (s.status === "closed") closed++;
      if (s.automatic) automated++;
    }
    return { open, draft, closed, automated };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (universityFilter !== "all" && s.university_id !== universityFilter) return false;
      if (!q) return true;
      const uni = universityById.get(s.university_id);
      return [s.name, uni?.name ?? "", uni?.city ?? "", s.starts_on, s.ends_on]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [sessions, query, statusFilter, universityFilter, universityById]);

  const uniExistingSessions = useMemo(
    () =>
      selectedUniId
        ? sessions.filter(
            (s) => s.university_id === selectedUniId && s.status !== "archived",
          )
        : [],
    [sessions, selectedUniId],
  );

  const draftDays = startsOn && endsOn ? durationDays(startsOn, endsOn) : null;
  const invalidOrder = Boolean(startsOn && endsOn && endsOn <= startsOn);
  const overlappingSession = useMemo(() => {
    if (!selectedUniId || !startsOn || !endsOn || endsOn <= startsOn) return null;
    return (
      uniExistingSessions.find(
        (s) => startsOn < s.ends_on && endsOn > s.starts_on,
      ) ?? null
    );
  }, [selectedUniId, startsOn, endsOn, uniExistingSessions]);
  const spansOverYear =
    Boolean(startsOn && endsOn && endsOn > startsOn) &&
    annualSessionWouldOverlap(startsOn, endsOn);

  return (
    <section id="sessions" aria-labelledby="sessions-heading" className="mt-6 space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Open sessions", value: counts.open, note: "Accepting bookings", tone: "text-emerald-800" },
          { label: "Scheduled drafts", value: counts.draft, note: "Open on start date", tone: "text-[var(--forest)]" },
          { label: "Closed", value: counts.closed, note: "Past or paused", tone: "text-amber-900" },
          { label: "Auto-renew enabled", value: counts.automated, note: "Automatic calendar", tone: "text-[var(--forest)]" },
        ].map((stat) => (
          <div key={stat.label} className="admin-card px-4 py-3.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">{stat.label}</p>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${stat.tone}`}>{stat.value}</p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{stat.note}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(20rem,0.85fr)]">
        <div className="admin-card min-w-0 overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-4 sm:px-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Academic calendar
            </p>
            <h2 id="sessions-heading" className="mt-0.5 text-lg font-bold text-[var(--forest)]">
              Sessions by institution ({filteredSessions.length})
            </h2>
          </div>

          <div className="admin-record-filters">
            <label>
              <span>Search session or institution</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. 2026 / 2027 or campus name"
              />
            </label>
            <label>
              <span>Institution</span>
              <select
                value={universityFilter}
                onChange={(e) => setUniversityFilter(e.target.value)}
              >
                <option value="all">All institutions</option>
                {universities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="open">Open</option>
                <option value="draft">Draft</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>

          {filteredSessions.length === 0 ? (
            <p className="p-6 text-sm text-[var(--muted)]" role="status">
              {sessions.length === 0
                ? "No academic sessions yet. Create a draft session on the right to begin."
                : "No academic sessions match these filters."}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {filteredSessions.map((session) => {
                const university = universityById.get(session.university_id);
                const days = durationDays(session.starts_on, session.ends_on);
                const isEditing = editingId === session.id;

                return (
                  <li key={session.id} className="p-4 sm:px-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[var(--forest)]">{session.name}</h3>
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                              statusStyles[session.status] ??
                              "border-[var(--border)] bg-white text-[var(--muted)]"
                            }`}
                          >
                            {session.status.replaceAll("_", " ")}
                          </span>
                          {session.automatic !== undefined ? (
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                session.automatic
                                  ? "bg-[var(--cream)] text-[var(--forest)]"
                                  : "bg-stone-100 text-[var(--muted)]"
                              }`}
                            >
                              {session.automatic ? "Auto-open & renew" : "Automation paused"}
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-1 text-sm text-[var(--muted)]">
                          {university
                            ? `${university.name} · ${university.city}`
                            : "Institution unavailable"}
                        </p>

                        <p className="mt-1.5 text-xs font-medium tabular-nums text-[var(--forest)]">
                          {formatDate(session.starts_on)} – {formatDate(session.ends_on)}
                          {days ? (
                            <span className="ml-2 font-normal text-[var(--muted)]">({days} days)</span>
                          ) : null}
                        </p>

                        {session.automatic && annualSessionWouldOverlap(session.starts_on, session.ends_on) ? (
                          <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">
                            Spans more than one year. Shorten the range before a next-year draft can be prepared automatically.
                          </p>
                        ) : null}

                        {session.automatic && session.status === "closed" ? (
                          <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">
                            Closed manually. Activate it if you want bookings to reopen; automation will not reopen a closed session.
                          </p>
                        ) : null}
                      </div>

                      {session.status === "archived" ? (
                        <span className="text-xs font-semibold text-[var(--muted)]">Archived</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <form action={setAcademicSessionStatus}>
                            <input type="hidden" name="sessionId" value={session.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={session.status === "open" ? "closed" : "open"}
                            />
                            <ActionSubmitButton
                              pendingText="Saving…"
                              className="admin-row-action"
                            >
                              {session.status === "open" ? "Deactivate" : "Activate"}
                            </ActionSubmitButton>
                          </form>

                          {session.automatic !== undefined ? (
                            <form action={setSessionAutomation}>
                              <input type="hidden" name="sessionId" value={session.id} />
                              <input type="hidden" name="automatic" value={String(!session.automatic)} />
                              <ActionSubmitButton pendingText="Saving…" className="admin-row-action">
                                {session.automatic ? "Pause auto" : "Enable auto"}
                              </ActionSubmitButton>
                            </form>
                          ) : null}

                          <button
                            type="button"
                            aria-expanded={isEditing}
                            onClick={() => setEditingId(isEditing ? null : session.id)}
                            className="admin-row-action"
                          >
                            {isEditing ? "Close dates" : "Edit dates"}
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing && session.status !== "archived" ? (
                      <form
                        action={updateAcademicSessionDates}
                        className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--paper)] p-4"
                      >
                        <input type="hidden" name="sessionId" value={session.id} />
                        <input type="hidden" name="expectedStartsOn" value={session.starts_on} />
                        <input type="hidden" name="expectedEndsOn" value={session.ends_on} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-sm font-semibold">
                            Starts on
                            <input
                              className={fieldClassName}
                              type="date"
                              name="startsOn"
                              defaultValue={session.starts_on}
                              required
                            />
                          </label>
                          <label className="block text-sm font-semibold">
                            Ends on
                            <input
                              className={fieldClassName}
                              type="date"
                              name="endsOn"
                              defaultValue={session.ends_on}
                              required
                            />
                          </label>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                          Dates cannot change once a booking references this session, and must not overlap another session for the same institution.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <ActionSubmitButton pendingText="Saving…" className={buttonClassName}>
                            Save dates
                          </ActionSubmitButton>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="admin-row-action"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form
          action={createAcademicSession}
          className="admin-card p-5 lg:sticky lg:top-20"
        >
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            New calendar entry
          </p>
          <h3 className="mt-1 text-lg font-bold text-[var(--forest)]">
            Create academic session
          </h3>
          <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
            Sessions start as drafts, open automatically on their start date, and prepare a next-year draft when dates do not overlap.
          </p>

          <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">
            Institution
            <select
              name="universityId"
              required
              value={selectedUniId}
              onChange={(e) => setSelectedUniId(e.target.value)}
              className={fieldClassName}
            >
              <option value="" disabled>
                Select an institution
              </option>
              {universities.map((university) => (
                <option key={university.id} value={university.id}>
                  {university.name} · {university.city}
                </option>
              ))}
            </select>
          </label>

          {selectedUniId ? (
            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--paper)] p-3 text-xs">
              <p className="font-semibold text-[var(--forest)]">
                Existing dates for {universityById.get(selectedUniId)?.name}
              </p>
              {uniExistingSessions.length === 0 ? (
                <p className="mt-1 text-[var(--muted)]">No active or draft sessions yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-1 text-[var(--muted)] tabular-nums">
                  {uniExistingSessions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--forest)]">{s.name}</span>
                      <span className="shrink-0">
                        {formatDate(s.starts_on)} – {formatDate(s.ends_on)} ({s.status})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
            Session name
            <input
              name="name"
              required
              maxLength={120}
              placeholder="2026 / 2027 academic year"
              className={fieldClassName}
            />
          </label>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Starts on
              <input
                name="startsOn"
                type="date"
                required
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
                className={fieldClassName}
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Ends on
              <input
                name="endsOn"
                type="date"
                required
                value={endsOn}
                min={startsOn || undefined}
                onChange={(e) => setEndsOn(e.target.value)}
                className={fieldClassName}
              />
            </label>
          </div>

          {draftDays ? (
            <p className="mt-2.5 text-xs font-medium text-[var(--forest)]">
              Duration: <span className="tabular-nums">{draftDays} days</span>
            </p>
          ) : null}

          {invalidOrder ? (
            <p role="alert" className="mt-2.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              End date must be after the start date.
            </p>
          ) : overlappingSession ? (
            <p role="alert" className="mt-2.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              Overlaps with {overlappingSession.name} ({formatDate(overlappingSession.starts_on)} – {formatDate(overlappingSession.ends_on)}).
            </p>
          ) : spansOverYear ? (
            <p className="mt-2.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              Dates span more than a year; automatic next-year renewal will wait until the range is shortened.
            </p>
          ) : null}

          <ActionSubmitButton
            pendingText="Creating session…"
            disabled={universities.length === 0 || invalidOrder || Boolean(overlappingSession)}
            className={`${buttonClassName} mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Create draft session
          </ActionSubmitButton>

          {universities.length === 0 ? (
            <p className="mt-2 text-xs leading-5 text-amber-800">
              Add an institution before creating an academic session.
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
