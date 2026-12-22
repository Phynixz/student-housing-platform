import SupportThread, { type Reply } from "@/components/SupportThread";
import MaintenanceQueue from "@/components/admin/MaintenanceQueue";
import { supportStaff } from "@/lib/admin/admin-session";
import { handleCase } from "./actions";
import AdminPropertyScope, { propertyScope } from "@/components/admin/AdminPropertyScope";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import { Suspense } from "react";
import Link from "next/link";

import { updatePropertyReportStatus, updateSupportRequestStatus } from "@/app/admin/reviews/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import {
  getAdminPropertyReports,
  getRecentListingActivity,
  getAdminSupportRequests,
  requireAdmin,
} from "@/lib/data/admin";
import { getUniversities } from "@/lib/data/universities";
import { supabaseSecretRest, isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminOperationsPageProps {
  searchParams: Promise<{
    view?: string;
    "table.maintenance.record"?:string;
    "table.support-requests.record"?:string;
    propertyId?: string;
    error?: string;
    message?: string;
  }>;
}

function reportReasonLabel(value: string) {
  const labels: Record<string, string> = {
    wrong_price: "Incorrect price or fees",
    unavailable: "Property or rooms unavailable",
    misleading_photos: "Misleading property photos",
    suspicious_payment: "Suspicious payment request",
    wrong_location: "Incorrect location information",
    other: "Other issue",
  };

  return labels[value] ?? value.replaceAll("_", " ");
}

function supportCategoryLabel(value: string) {
  const labels: Record<string, string> = {
    account: "Account",
    property: "Property",
    inspection: "Inspection",
    payment: "Payment",
    privacy: "Privacy",
    other: "Other",
  };

  return labels[value] ?? value;
}

function receivedDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

function CloseCaseForm({ kind, id }: { kind: "report" | "support"; id: string }) {
  return (
    <form
      className="mt-4 grid gap-3"
      action={kind === "report" ? updatePropertyReportStatus : updateSupportRequestStatus}
    >
      <input type="hidden" name={kind === "report" ? "reportId" : "requestId"} value={id} />
      <input type="hidden" name="returnTo" value="/admin/operations" />
      <label className="grid gap-2 text-sm font-semibold">
        Internal resolution note (required)
        <textarea
          name="resolutionNote"
          required
          maxLength={1000}
          rows={3}
          placeholder="What happened and why are you closing this case?"
          className="w-full rounded-xl border border-[var(--border)] bg-white p-3 font-normal"
        />
      </label>
      <div className="flex gap-2">
        <ActionSubmitButton
          name="status"
          value="resolved"
          pendingText="Resolving..."
          className="rounded-xl bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white"
        >
          Resolve
        </ActionSubmitButton>
        <ActionSubmitButton
          name="status"
          value="dismissed"
          confirmMessage="Dismiss this case and save the internal note?"
          pendingText="Dismissing..."
          className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold"
        >
          Dismiss
        </ActionSubmitButton>
      </div>
    </form>
  );
}

type Resolution = {
  id: string;
  decision: string;
  note: string;
  created_at: string;
  reports: { id: string; reason: string; properties: { name: string } | null } | null;
  support_requests: { id: string; subject: string; message: string; support_messages: Reply[] } | null;
};

async function resolutionHistory(propertyId?: string) {
  try {
    const rows = await supabaseSecretRest<Resolution[]>(
      "admin_case_resolutions?select=id,decision,note,created_at,reports" +
        (propertyId ? "!inner" : "") +
        "(id,reason,properties(name)),support_requests(id,subject,message,support_messages(id,sender,message,created_at))&support_requests.support_messages.order=created_at.asc&order=created_at.desc&limit=100" +
        (propertyId ? "&reports.property_id=eq." + encodeURIComponent(propertyId) : ""),
    );
    const events = rows.length
      ? await supabaseSecretRest<{ record_id: string; actor: string }[]>(
          "audit_events?select=record_id,actor&entity=eq.admin_case_resolutions&action=eq.insert&record_id=in.(" +
            rows.map((row) => row.id).join(",") +
            ")&order=id.desc",
        )
      : [];
    const actors = new Map(events.map((event) => [event.record_id, event.actor]));
    return rows.map((row) => ({ ...row, actor: actors.get(row.id) ?? "Unknown" }));
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/"code"\s*:\s*"([A-Z0-9]+)"/)?.[1] : undefined;
    if (code !== "PGRST205") console.error("Unable to load resolution history.", code ?? "Request failed");
    return null;
  }
}

async function AdminOperationsContent({ searchParams }: AdminOperationsPageProps) {
  const staff = await requireAdmin("/admin/operations");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Operations & support" />;
  }

  const query = await searchParams;
  const propertyId = propertyScope(query.propertyId);
  const tabs = [["reports","Property reports"],["support","Support requests"],["maintenance","Maintenance"],["resolutions","Resolution history"],
   ...(staff.role==="support"?[]:[["audit","Moderation history"]]),["institutions","Universities"]];
  const view=query["table.maintenance.record"]?"maintenance":query["table.support-requests.record"]?"support":
    tabs.find(([key])=>key===query.view)?.[0] ?? "reports";
  const [reports, supportQueue, resolutions, assignees, universities, activity] = await Promise.all([
    view==="reports" ? getAdminPropertyReports(propertyId) : [],
    view==="support" ? getAdminSupportRequests() : {status:"unavailable" as const},
    view==="resolutions" ? resolutionHistory(propertyId) : null,
    view==="support" ? supportStaff() : [],
    view==="institutions" ? getUniversities() : [],
    view==="audit" && staff.role!=="support" ? getRecentListingActivity() : null,
  ]);
  const supportRequests = supportQueue.status === "available" ? supportQueue.requests : [];

  return (
    <div className="admin-page">
      <AdminPageHeading title="Support & reports">Review reports and follow up with students and landlords.</AdminPageHeading>
      <nav className="admin-review-queues" aria-label="Operations">
        {tabs.map(([key,label])=><Link key={key} aria-current={view===key?"page":undefined} href={"/admin/operations?view="+key+(propertyId && ["reports","resolutions"].includes(key)?"&propertyId="+propertyId:"")}>{label}</Link>)}
      </nav>

      <AdminActionFeedback message={query.message} error={query.error} />

      {view==="reports" && (      <section id="reports" aria-labelledby="reports-title" className="mt-10 scroll-mt-28">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--emerald)]">
              Marketplace reports
            </p>
            <h2 id="reports-title" className="mt-1 text-2xl font-bold text-[var(--forest)]">
              Active property reports
            </h2>
          </div>
          {staff.role !== "support" && (
            <Link
              href="/admin/reviews"
              className="text-sm font-semibold text-[var(--forest)] underline-offset-4 hover:underline"
            >
              Review property submissions
            </Link>
          )}
        </div>

        <AdminPropertyScope id={propertyId} label="Active reports" reset="/admin/operations#reports" />
        <AdminRecordTable
          label="Property reports"
          columns={["Report", "Property", "Received", "Status"]}
          searchLabel="Search report or property"
          empty="There are no active property reports."
          filters={[
            { value: "open", label: "Open" },
            { value: "reviewing", label: "Reviewing" },
          ]}
          records={reports.map((report) => ({
            id: report.id,
            title: reportReasonLabel(report.reason),
            status: report.status,
            searchable: [
              reportReasonLabel(report.reason),
              report.properties?.name,
              report.properties?.area,
            ].join(" "),
            cells: [
              reportReasonLabel(report.reason),
              report.properties?.name ?? "Unavailable",
              receivedDate(report.created_at),
              <AdminStatus key="status" tone={report.status === "open" ? "pending" : "neutral"}>
                {report.status}
              </AdminStatus>,
            ],
            detail: (
              <article key={report.id} className="min-w-0">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      {report.status.replaceAll("_", " ")} · {receivedDate(report.created_at)}
                    </p>
                    <h3 className="mt-2 text-lg font-bold text-[var(--forest)]">
                      {reportReasonLabel(report.reason)}
                    </h3>
                    {report.properties ? (
                      <Link
                        href={`/properties/${report.properties.slug}`}
                        className="mt-1 inline-flex text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
                      >
                        {report.properties.name} · {report.properties.area}
                      </Link>
                    ) : null}
                    {report.details ? (
                      <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[var(--muted)]">
                        {report.details}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {report.status === "open" ? (
                      <form action={updatePropertyReportStatus}>
                        <input type="hidden" name="reportId" value={report.id} />
                        <input type="hidden" name="status" value="reviewing" />
                        <input type="hidden" name="returnTo" value="/admin/operations" />
                        <ActionSubmitButton
                          pendingText="Starting review…"
                          className="rounded-xl bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white"
                        >
                          Start review
                        </ActionSubmitButton>
                      </form>
                    ) : null}
                  </div>
                </div>
                <CloseCaseForm kind="report" id={report.id} />
              </article>
            ),
          }))}
        />
      </section>)}

      {view==="support" && (      <section id="support" aria-labelledby="support-title" className="mt-10">
        <div className="border-b border-[var(--border)] pb-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--emerald)]">Support desk</p>
          <h2 id="support-title" className="mt-1 text-2xl font-bold text-[var(--forest)]">
            Student and provider requests
          </h2>
        </div>

        {supportQueue.status === "unavailable" ? (
          <div
            role="status"
            className="mt-5 rounded-3xl border border-amber-300 bg-amber-50 px-6 py-5 text-sm leading-6 text-amber-950"
          >
            Support records are unavailable in this environment.
          </div>
        ) : (
          <AdminRecordTable
            label="Support requests"
            columns={["Subject", "Category", "Received", "Status"]}
            searchLabel="Search subject, category or contact"
            empty="There are no active support requests."
            filters={[
              { value: "open", label: "Open" },
              { value: "in_progress", label: "In progress" },
            ]}
            records={supportRequests.map((request) => ({
              id: request.id,
              title: request.subject,
              status: request.status,
              searchable: [
                request.subject,
                supportCategoryLabel(request.category),
                request.contact_email,
              ].join(" "),
              cells: [
                request.subject,
                supportCategoryLabel(request.category),
                receivedDate(request.created_at),
                <AdminStatus key="status" tone={request.status === "open" ? "pending" : "neutral"}>
                  {request.status.replaceAll("_", " ")}
                </AdminStatus>,
              ],
              detail: (
                <article key={request.id} className="min-w-0">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold text-[var(--forest)]">
                          {supportCategoryLabel(request.category)}
                        </span>
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold capitalize text-amber-900">
                          {request.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-bold text-[var(--forest)]">{request.subject}</h3>
                      <a
                        href={`mailto:${request.contact_email}`}
                        className="mt-1 inline-flex break-all text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
                      >
                        {request.contact_email}
                      </a>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        Received {receivedDate(request.created_at)}
                      </p>
                      <p className="mt-4 whitespace-pre-line rounded-2xl bg-[var(--paper)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
                        {request.message}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {request.status === "open" ? (
                        <form action={updateSupportRequestStatus}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="status" value="in_progress" />
                          <input type="hidden" name="returnTo" value="/admin/operations" />
                          <ActionSubmitButton
                            pendingText="Starting follow-up…"
                            className="rounded-xl bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white"
                          >
                            Start follow-up
                          </ActionSubmitButton>
                        </form>
                      ) : null}
                    </div>
                  </div>
                  <form action={handleCase} className="mt-4 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="action" value="assign" />
                    <input type="hidden" name="id" value={request.id} />
                    <label>
                      Assigned staff{" "}
                      <select
                        required
                        className="rounded border p-2"
                        name="staff"
                        defaultValue={request.support_assignments?.staff ?? ""}
                      >
                        <option value="">Unassigned</option>
                        {assignees.map((email) => (
                          <option key={email}>{email}</option>
                        ))}
                      </select>
                    </label>
                    <button className="admin-row-action">Assign</button>
                  </form>
                  <SupportThread id={request.id} replies={request.support_messages} action={handleCase} />
                  <CloseCaseForm kind="support" id={request.id} />
                </article>
              ),
            }))}
          />
        )}
      </section>)}

      {view==="maintenance" && <MaintenanceQueue />}
      {view==="resolutions" && (      <section id="resolutions" className="admin-section">
        <h2>Resolution history</h2>
        <p className="admin-section-description">
          {propertyId
            ? "Latest 100 report decisions for this property."
            : "Latest 100 report and support decisions across all properties."}{" "}
          Notes are internal.
        </p>
        {resolutions === null ? (
          <p role="status">Resolution history is unavailable.</p>
        ) : (
          <AdminRecordTable
            label="Resolution history"
            filters={[
              { value: "resolved", label: "Resolved" },
              { value: "dismissed", label: "Dismissed" },
            ]}
            columns={["Case", "Decision", "Staff", "Closed", "Internal note"]}
            searchLabel="Search case, staff, ID or note"
            empty="No decisions recorded yet."
            records={resolutions.map((row) => {
              const title = row.reports
                ? [row.reports.properties?.name, reportReasonLabel(row.reports.reason)].join(" / ")
                : "Support / " + row.support_requests?.subject;
              const caseId = row.reports?.id ?? row.support_requests?.id;
              return {
                id: row.id,
                status: row.decision,
                title,
                searchable: [title, caseId, row.actor, row.note].join(" "),
                cells: [
                  title,
                  row.decision,
                  (row.decision === "dismissed" ? "Dismissed by " : "Resolved by ") + row.actor,
                  receivedDate(row.created_at),
                  row.note,
                ],
                detail: (
                  <div>
                    <p>{caseId}</p>
                    {row.support_requests && (
                      <>
                        <p className="mt-3 whitespace-pre-wrap break-words">{row.support_requests.message}</p>
                        <SupportThread
                          id={row.support_requests.id}
                          replies={row.support_requests.support_messages}
                        />
                      </>
                    )}
                    <h3 className="mt-4 font-semibold">Internal note</h3>
                    <p className="mt-2 whitespace-pre-wrap break-words">{row.note}</p>
                  </div>
                ),
              };
            })}
          />
        )}
      </section>)}

      {view==="audit" && staff.role !== "support" && (
        <section id="audit" className="admin-section" aria-labelledby="audit-title">
          <h2 id="audit-title">Moderation history</h2>
          <p className="admin-section-description">
            Latest 20 provider and listing verification events.{" "}
            <Link href="/admin/reviews?queue=property-details" className="underline underline-offset-4">
              Property detail decisions
            </Link>{" "}
            are recorded against their submissions.
          </p>
          {activity === null ? (
            <p className="admin-card p-4 text-sm" role="status">
              Moderation records are unavailable.
            </p>
          ) : (
            <AdminRecordTable
              label="Recent moderation events"
              columns={["Record", "Decision", "Recorded", "Note"]}
              empty="There are no recorded provider or listing decisions."
              records={activity.map((event) => {
                const record =
                  event.properties?.name ?? event.providers?.display_name ?? "Unavailable record";
                const labels: Record<string, string> = {
                  property_published: "Listing published",
                  property_rejected: "Listing rejected",
                  provider_verified: "Provider verified",
                };
                return {
                  id: event.id,
                  title: record,
                  cells: [
                    record,
                    labels[event.action] ?? event.action.replaceAll("_", " "),
                    receivedDate(event.created_at),
                    event.notes || "No note",
                  ],
                };
              })}
            />
          )}
        </section>
      )}

      {view==="institutions" && (      <section id="institutions" aria-labelledby="institutions-title" className="admin-card mt-10">
        <div className="border-b border-[var(--border)] p-5">
          <h2 id="institutions-title" className="mt-1 text-xl font-bold text-[var(--forest)]">
            Partner universities
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Read-only university directory.</p>
        </div>
        {universities.length > 0 ? (
          <ul className="divide-y divide-[var(--border)] sm:grid sm:grid-cols-2 sm:divide-y-0">
            {universities.map((university) => (
              <li
                key={university.id}
                className="border-b border-[var(--border)] px-5 py-4 text-sm font-semibold text-[var(--forest)] last:border-b-0 sm:border-r sm:odd:border-r sm:even:border-r-0"
              >
                {university.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-6 text-sm text-[var(--muted)]">No university records are available.</p>
        )}
      </section>)}
    </div>
  );
}

export default function AdminOperationsPage({ searchParams }: AdminOperationsPageProps) {
  return (
    <AdminWorkspaceNav current="operations">
      <Suspense
        fallback={
          <div
            role="status"
            aria-label="Loading operations and support queues"
            aria-busy="true"
            className="mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-16"
          >
            <span className="sr-only">Loading operations and support queues…</span>
            <div className="ui-skeleton h-10 max-w-xl rounded-2xl" />
            <div className="ui-skeleton mt-8 h-48 rounded-2xl" />
            <div className="ui-skeleton mt-6 h-64 rounded-2xl" />
          </div>
        }
      >
        <AdminOperationsContent searchParams={searchParams} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
