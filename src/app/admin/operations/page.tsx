import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import { Suspense } from "react";
import Link from "next/link";

import {
  updatePropertyReportStatus,
  updateSupportRequestStatus,
} from "@/app/admin/reviews/actions";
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
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminOperationsPageProps {
  searchParams: Promise<{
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

async function AdminOperationsContent({
  searchParams,
}: AdminOperationsPageProps) {
  await requireAdmin("/admin/operations");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Operations & support" />;
  }

  const [reports, supportQueue, query, universities, activity] = await Promise.all([
    getAdminPropertyReports(),
    getAdminSupportRequests(),
    searchParams,
    getUniversities(),
    getRecentListingActivity(),
  ]);
  const supportRequests =
    supportQueue.status === "available" ? supportQueue.requests : [];

  return (
      <div className="admin-page">
        <AdminPageHeading title="Support & reports" shortcuts={[
          { href: "#reports", label: "Property reports", count: reports.length },
          { href: "#support", label: "Support requests", count: supportQueue.status === "available" ? supportRequests.length : "Unavailable" },
          { href: "#audit", label: "Moderation history" },
          { href: "#institutions", label: "Partner universities" },
        ]}>
          Review reported listings and track support cases through resolution.
        </AdminPageHeading>

        <AdminActionFeedback message={query.message} error={query.error} />

        <section
          id="reports"
          aria-labelledby="reports-title"
          className="mt-10 scroll-mt-28"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--emerald)]">
                Marketplace reports
              </p>
              <h2
                id="reports-title"
                className="mt-1 text-2xl font-bold text-[var(--forest)]"
              >
                Active property reports
              </h2>
            </div>
            <Link
              href="/admin/reviews"
              className="text-sm font-semibold text-[var(--forest)] underline-offset-4 hover:underline"
            >
              Review property submissions
            </Link>
          </div>

          <AdminRecordTable label="Property reports" columns={["Report", "Property", "Received", "Status"]}
            searchLabel="Search report or property" empty="There are no active property reports."
            filters={[{ value: "open", label: "Open" }, { value: "reviewing", label: "Reviewing" }]}
            records={reports.map((report) => ({
              id: report.id, title: reportReasonLabel(report.reason), status: report.status,
              searchable: [reportReasonLabel(report.reason), report.properties?.name, report.properties?.area].join(" "),
              cells: [reportReasonLabel(report.reason), report.properties?.name ?? "Unavailable", receivedDate(report.created_at), <AdminStatus key="status" tone={report.status === "open" ? "pending" : "neutral"}>{report.status}</AdminStatus>],
              detail: (<article
                  key={report.id}
                  className="min-w-0"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                        {report.status.replaceAll("_", " ")} ·{" "}
                        {receivedDate(report.created_at)}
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
                          <input
                            type="hidden"
                            name="reportId"
                            value={report.id}
                          />
                          <input
                            type="hidden"
                            name="status"
                            value="reviewing"
                          />
                          <input
                            type="hidden"
                            name="returnTo"
                            value="/admin/operations"
                          />
                          <ActionSubmitButton
                            pendingText="Starting review…"
                            className="rounded-xl bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white"
                          >
                            Start review
                          </ActionSubmitButton>
                        </form>
                      ) : null}
                      <form action={updatePropertyReportStatus}>
                        <input
                          type="hidden"
                          name="reportId"
                          value={report.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value="resolved"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/admin/operations"
                        />
                        <ActionSubmitButton
                          pendingText="Resolving…"
                          className="rounded-xl border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800"
                        >
                          Resolve
                        </ActionSubmitButton>
                      </form>
                      <form action={updatePropertyReportStatus}>
                        <input
                          type="hidden"
                          name="reportId"
                          value={report.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value="dismissed"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/admin/operations"
                        />
                        <ActionSubmitButton
                          pendingText="Dismissing…"
                          className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--muted)]"
                        >
                          Dismiss
                        </ActionSubmitButton>
                      </form>
                    </div>
                  </div>
                </article>),
            }))} />
        </section>

        <section id="support" aria-labelledby="support-title" className="mt-10">
          <div className="border-b border-[var(--border)] pb-3">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--emerald)]">
              Support desk
            </p>
            <h2
              id="support-title"
              className="mt-1 text-2xl font-bold text-[var(--forest)]"
            >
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
            <AdminRecordTable label="Support requests" columns={["Subject", "Category", "Received", "Status"]}
              searchLabel="Search subject, category or contact" empty="There are no active support requests."
              filters={[{ value: "open", label: "Open" }, { value: "in_progress", label: "In progress" }]}
              records={supportRequests.map((request) => ({
                id: request.id, title: request.subject, status: request.status,
                searchable: [request.subject, supportCategoryLabel(request.category), request.contact_email].join(" "),
                cells: [request.subject, supportCategoryLabel(request.category), receivedDate(request.created_at), <AdminStatus key="status" tone={request.status === "open" ? "pending" : "neutral"}>{request.status.replaceAll("_", " ")}</AdminStatus>],
                detail: (<article
                  key={request.id}
                  className="min-w-0"
                >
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
                      <h3 className="mt-3 text-lg font-bold text-[var(--forest)]">
                        {request.subject}
                      </h3>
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
                          <input
                            type="hidden"
                            name="requestId"
                            value={request.id}
                          />
                          <input
                            type="hidden"
                            name="status"
                            value="in_progress"
                          />
                          <input
                            type="hidden"
                            name="returnTo"
                            value="/admin/operations"
                          />
                          <ActionSubmitButton
                            pendingText="Starting follow-up…"
                            className="rounded-xl bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white"
                          >
                            Start follow-up
                          </ActionSubmitButton>
                        </form>
                      ) : null}
                      <form action={updateSupportRequestStatus}>
                        <input
                          type="hidden"
                          name="requestId"
                          value={request.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value="resolved"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/admin/operations"
                        />
                        <ActionSubmitButton
                          pendingText="Resolving…"
                          className="rounded-xl border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-800"
                        >
                          Resolve
                        </ActionSubmitButton>
                      </form>
                      <form action={updateSupportRequestStatus}>
                        <input
                          type="hidden"
                          name="requestId"
                          value={request.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value="dismissed"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/admin/operations"
                        />
                        <ActionSubmitButton
                          pendingText="Dismissing…"
                          className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--muted)]"
                        >
                          Dismiss
                        </ActionSubmitButton>
                      </form>
                    </div>
                  </div>
                </article>),
              }))} />
          )}
        </section>

        <section id="audit" className="admin-section" aria-labelledby="audit-title">
          <h2 id="audit-title">Moderation history</h2>
          <p className="admin-section-description">Latest 20 provider and listing verification events. <Link href="/admin/reviews?queue=property-details" className="underline underline-offset-4">Property detail decisions</Link> are recorded against their submissions.</p>
          {activity === null ? <p className="admin-card p-4 text-sm" role="status">Moderation records are unavailable.</p> : (
            <AdminRecordTable label="Recent moderation events" columns={["Record", "Decision", "Recorded", "Note"]}
              empty="There are no recorded provider or listing decisions."
              records={activity.map((event) => {
                const record = event.properties?.name ?? event.providers?.display_name ?? "Unavailable record";
                const labels: Record<string, string> = { property_published: "Listing published", property_rejected: "Listing rejected", provider_verified: "Provider verified" };
                return { id: event.id, title: record, cells: [record, labels[event.action] ?? event.action.replaceAll("_", " "), receivedDate(event.created_at), event.notes || "No note"] };
              })} />
          )}
        </section>

        <section
          id="institutions"
          aria-labelledby="institutions-title"
          className="admin-card mt-10"
        >
          <div className="border-b border-[var(--border)] p-5">
            <h2
              id="institutions-title"
              className="mt-1 text-xl font-bold text-[var(--forest)]"
            >
              Partner universities
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              Read-only university directory.
            </p>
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
            <p className="px-5 py-6 text-sm text-[var(--muted)]">
              No university records are available.
            </p>
          )}
        </section>


      </div>
  );
}

export default function AdminOperationsPage({
  searchParams,
}: AdminOperationsPageProps) {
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
            <span className="sr-only">
              Loading operations and support queues…
            </span>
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
