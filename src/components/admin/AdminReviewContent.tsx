import Image from "next/image";
import Link from "next/link";

import {
  approveProperty,
  rejectProperty,
  reviewPropertyDetails,
  updatePropertyReportStatus,
  updateSupportRequestStatus,
  verifyProvider,
} from "@/app/admin/reviews/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import {
  getAdminPropertyReports,
  getPendingPropertyReviews,
  getPendingProviderVerifications,
  getAdminSupportRequests,
} from "@/lib/data/admin";
import {
  ADMIN_PROPERTY_DETAIL_PAGE_SIZE,
  getAdminPropertyDetailSubmissions,
  type PropertyDetailReviewFilter,
} from "@/lib/data/property-details";
import { getAmenities } from "@/lib/data/amenities";
import { adminPropertyImageUrl } from "@/lib/property-images";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";

interface AdminReviewContentProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
    detailStatus?: string | string[];
    detailOffset?: string | string[];
  }>;
}

const propertyDetailFilters: {
  value: PropertyDetailReviewFilter;
  label: string;
}[] = [
  { value: "all", label: "All submissions" },
  { value: "pending_review", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "changes_requested", label: "Changes requested" },
  { value: "rejected", label: "Rejected" },
];

function providerTypeLabel(value: string) {
  return value.replaceAll("_", " ");
}

function propertyDetailStatusLabel(
  status: string,
  photosPublishedAt: string | null,
) {
  if (status === "approved" && !photosPublishedAt) {
    return "Approved · photos awaiting publication";
  }

  const labels: Record<string, string> = {
    pending_review: "Pending agency review",
    approved: "Approved",
    changes_requested: "Changes requested",
    rejected: "Rejected",
  };

  return labels[status] ?? status.replaceAll("_", " ");
}

function propertyDetailStatusClass(status: string) {
  const classes: Record<string, string> = {
    pending_review: "border-amber-200 bg-amber-50 text-amber-900",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-900",
    changes_requested: "border-sky-200 bg-sky-50 text-sky-900",
    rejected: "border-red-200 bg-red-50 text-red-800",
  };

  return classes[status] ?? "border-[var(--border)] bg-[var(--cream)] text-[var(--forest)]";
}

function propertyDetailQueueUrl(
  status: PropertyDetailReviewFilter,
  offset: number,
) {
  const query = new URLSearchParams();
  if (status !== "all") query.set("detailStatus", status);
  if (offset > 0) query.set("detailOffset", String(offset));
  const queryString = query.toString();
  return `${queryString ? `/admin/reviews?${queryString}` : "/admin/reviews"}#property-details`;
}

function adminDate(value: string | null) {
  if (!value) return "Date unavailable";
  return `${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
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

export default async function AdminReviewContent({
  searchParams,
}: AdminReviewContentProps) {
  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Review queues" />;
  }

  const params = await searchParams;
  const requestedDetailStatus = Array.isArray(params.detailStatus)
    ? params.detailStatus[0]
    : params.detailStatus;
  const requestedDetailOffset = Array.isArray(params.detailOffset)
    ? params.detailOffset[0]
    : params.detailOffset;
  const selectedDetailStatus =
    propertyDetailFilters.find((filter) => filter.value === requestedDetailStatus)
      ?.value ?? "all";
  const parsedDetailOffset =
    requestedDetailOffset && /^\d{1,8}$/.test(requestedDetailOffset)
      ? Number(requestedDetailOffset)
      : 0;
  const detailOffset = Number.isSafeInteger(parsedDetailOffset)
    ? Math.floor(parsedDetailOffset / ADMIN_PROPERTY_DETAIL_PAGE_SIZE) *
      ADMIN_PROPERTY_DETAIL_PAGE_SIZE
    : 0;
  const [
    properties,
    providersToVerify,
    reports,
    supportQueue,
    detailQueue,
    amenities,
  ] = await Promise.all([
    getPendingPropertyReviews(),
    getPendingProviderVerifications(),
    getAdminPropertyReports(),
    getAdminSupportRequests(),
    getAdminPropertyDetailSubmissions(selectedDetailStatus, detailOffset),
    getAmenities(),
  ]);
  const supportRequests =
    supportQueue.status === "available" ? supportQueue.requests : [];
  const propertyDetails =
    detailQueue.status === "available" ? detailQueue.submissions : [];
  const amenityDetails = new Map(
    amenities.map((amenity) => [
      amenity.id,
      { name: amenity.name, category: amenity.category },
    ]),
  );
  const formatNaira = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  });

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-16">
      <div className="rounded-3xl bg-[var(--forest)] p-7 text-white sm:p-9">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-[var(--gold)]">
          Marketplace operations
        </p>
        <div className="mt-3 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)] lg:items-end">
          <div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
              Trust, in the queue.
            </h1>
            <p className="mt-4 max-w-2xl leading-7 text-white/75">
              Review who can list, what students see, and the reports that keep
              accommodation information accountable.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              {
                href: "#providers",
                label: "Providers",
                count: providersToVerify.length,
                detail: "verification",
              },
              {
                href: "#properties",
                label: "Listings",
                count: properties.length,
                detail: "to review",
              },
              {
                href: "#property-details",
                label: "Details",
                count:
                  detailQueue.status === "available"
                    ? `${propertyDetails.length}${detailQueue.hasMore ? "+" : ""}`
                    : "—",
                detail:
                  detailQueue.status === "available"
                    ? "applications shown"
                    : "schema unavailable",
              },
              {
                href: "#reports",
                label: "Reports",
                count: reports.length,
                detail: "active",
              },
              {
                href: "#support",
                label: "Support",
                count:
                  supportQueue.status === "available"
                    ? supportRequests.length
                    : "—",
                detail:
                  supportQueue.status === "available"
                    ? "active"
                    : "schema unavailable",
              },
            ].map((queue) => (
              <a
                key={queue.href}
                href={queue.href}
                className="group rounded-2xl border border-white/15 bg-white/10 p-4 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
              >
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-white/80">
                  {queue.label}
                  <span
                    aria-hidden="true"
                    className="transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </span>
                <span className="mt-2 block text-3xl font-bold tabular-nums">
                  {queue.count}
                </span>
                <span className="text-xs text-white/65">{queue.detail}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {params.message ? (
        <div
          role="status"
          className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {params.message}
        </div>
      ) : null}
      {params.error ? (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {params.error}
        </div>
      ) : null}

      <section id="reports" aria-labelledby="reports-title" className="mt-10 scroll-mt-28">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-red-700">
            Listing reports
          </p>
          <h2 id="reports-title" className="mt-2 text-3xl font-bold text-[var(--forest)]">
            Student trust and moderation
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Reports are private. Review concerns about prices, availability,
            photos, locations or suspicious payment requests before deciding
            whether a listing needs further action.
          </p>
        </div>

        {reports.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center">
            <p className="text-sm text-[var(--muted)]">
              There are no active property reports.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {reports.map((report) => (
              <article
                key={report.id}
                className="rounded-3xl border border-[var(--border)] bg-white p-6"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
                        {reportReasonLabel(report.reason)}
                      </span>
                      <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
                        {report.status}
                      </span>
                    </div>

                    <h3 className="mt-3 text-xl font-bold text-[var(--forest)]">
                      {report.properties?.name ?? "Reported property"}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      {report.properties?.area ?? "Area unavailable"} · Reported{" "}
                      {new Date(report.created_at).toLocaleDateString("en-NG")}
                    </p>

                    {report.details ? (
                      <p className="mt-4 max-w-3xl rounded-2xl bg-[var(--cream)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
                        {report.details}
                      </p>
                    ) : (
                      <p className="mt-4 text-sm text-[var(--muted)]">
                        No additional details were provided.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {report.properties ? (
                      <Link
                        href={`/properties/${report.properties.slug}`}
                        className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)]"
                      >
                        Inspect listing
                      </Link>
                    ) : null}

                    {report.status === "open" ? (
                      <form action={updatePropertyReportStatus}>
                        <input type="hidden" name="reportId" value={report.id} />
                        <input type="hidden" name="status" value="reviewing" />
                        <ActionSubmitButton
                          pendingText="Opening review…"
                          className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white"
                        >
                          Start review
                        </ActionSubmitButton>
                      </form>
                    ) : null}

                    <form action={updatePropertyReportStatus}>
                      <input type="hidden" name="reportId" value={report.id} />
                      <input type="hidden" name="status" value="resolved" />
                      <ActionSubmitButton
                        pendingText="Resolving…"
                        className="rounded-xl border border-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-800"
                      >
                        Resolve
                      </ActionSubmitButton>
                    </form>

                    <form action={updatePropertyReportStatus}>
                      <input type="hidden" name="reportId" value={report.id} />
                      <input type="hidden" name="status" value="dismissed" />
                      <ActionSubmitButton
                        pendingText="Dismissing…"
                        className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--muted)]"
                      >
                        Dismiss
                      </ActionSubmitButton>
                    </form>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="providers" aria-labelledby="providers-title" className="mt-10 scroll-mt-28">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            Provider verification
          </p>
          <h2 id="providers-title" className="mt-2 text-3xl font-bold text-[var(--forest)]">
            Registered landlords, agents and managers
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Agents must be verified here before a property owner can assign them
            to manage student enquiries or room availability.
          </p>
        </div>

        {providersToVerify.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center">
            <p className="text-sm text-[var(--muted)]">
              No provider accounts are waiting for verification.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {providersToVerify.map((provider) => (
              <article
                key={provider.id}
                className="rounded-3xl border border-[var(--border)] bg-white p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      {providerTypeLabel(provider.provider_type)}
                    </p>
                    <h3 className="mt-2 text-xl font-bold text-[var(--forest)]">
                      {provider.display_name ?? "Unnamed provider"}
                    </h3>
                    <p className="mt-2 text-xs capitalize text-[var(--muted)]">
                      Status: {provider.verification_status}
                    </p>
                  </div>
                </div>

                <form action={verifyProvider} className="mt-5 space-y-3">
                  <input type="hidden" name="providerId" value={provider.id} />
                  <textarea
                    name="notes"
                    rows={2}
                    placeholder="Optional verification note"
                    className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 text-sm outline-none focus:border-[var(--emerald)]"
                  />
                  <ActionSubmitButton
                    pendingText="Verifying provider…"
                    className="w-full rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                  >
                    Verify {provider.provider_type === "agent" ? "agent" : "provider"}
                  </ActionSubmitButton>
                </form>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="support" aria-labelledby="support-title" className="mt-12 scroll-mt-28">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            Support desk
          </p>
          <h2 id="support-title" className="mt-2 text-3xl font-bold text-[var(--forest)]">
            Student and provider requests
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Support messages are private account information. Use the supplied
            email to reply, and only retain details needed to resolve the request.
          </p>
        </div>

        {supportQueue.status === "unavailable" ? (
          <div
            role="status"
            className="mt-6 rounded-3xl border border-amber-300 bg-amber-50 px-6 py-5 text-sm leading-6 text-amber-950"
          >
            <p className="font-semibold">Support queue unavailable</p>
            <p className="mt-1">
              The live Supabase schema does not expose the{" "}
              <code className="rounded bg-amber-100 px-1">support_requests</code>{" "}
              table (PGRST205). Other review queues remain available. Reconcile
              the schema before enabling support-request management.
            </p>
          </div>
        ) : supportRequests.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center">
            <p className="text-sm text-[var(--muted)]">
              There are no active support requests.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {supportRequests.map((request) => (
              <article
                key={request.id}
                className="rounded-3xl border border-[var(--border)] bg-white p-6"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold text-[var(--forest)]">
                        {supportCategoryLabel(request.category)}
                      </span>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold capitalize text-amber-900">
                        {request.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <h3 className="mt-3 text-xl font-bold text-[var(--forest)]">
                      {request.subject}
                    </h3>
                    <a
                      href={`mailto:${request.contact_email}`}
                      className="mt-1 inline-flex text-sm font-semibold text-[var(--emerald)] underline underline-offset-4"
                    >
                      {request.contact_email}
                    </a>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Received{" "}
                      {new Date(request.created_at).toLocaleDateString("en-NG")}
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
                        <ActionSubmitButton
                          pendingText="Starting follow-up…"
                          className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white"
                        >
                          Start follow-up
                        </ActionSubmitButton>
                      </form>
                    ) : null}
                    <form action={updateSupportRequestStatus}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <input type="hidden" name="status" value="resolved" />
                      <ActionSubmitButton
                        pendingText="Resolving…"
                        className="rounded-xl border border-emerald-200 px-4 py-2.5 text-sm font-semibold text-emerald-800"
                      >
                        Resolve
                      </ActionSubmitButton>
                    </form>
                    <form action={updateSupportRequestStatus}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <input type="hidden" name="status" value="dismissed" />
                      <ActionSubmitButton
                        pendingText="Dismissing…"
                        className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--muted)]"
                      >
                        Dismiss
                      </ActionSubmitButton>
                    </form>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="properties" aria-labelledby="properties-title" className="mt-12 scroll-mt-28">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            Property review
          </p>
          <h2 id="properties-title" className="mt-2 text-3xl font-bold text-[var(--forest)]">
            Accommodation awaiting publication
          </h2>
        </div>

      {properties.length === 0 ? (
        <section className="mt-10 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-14 text-center">
          <h2 className="text-2xl font-bold text-[var(--forest)]">
            Review queue is clear.
          </h2>
          <p className="mt-3 text-sm text-[var(--muted)]">
            New provider submissions will appear here automatically.
          </p>
          <Link
            href="/explore"
            className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
          >
            View public accommodation listings
          </Link>
        </section>
      ) : (
        <div className="mt-10 space-y-8">
          {properties.map((property) => {
            const provider = property.providers;
            const providerVerified =
              provider?.verification_status === "verified";

            return (
              <article
                key={property.id}
                className="overflow-hidden rounded-3xl border border-[var(--border)] bg-white"
              >
                <div className="border-b border-[var(--border)] p-6 sm:p-8">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                          Pending review
                        </span>
                        <span className="rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-[var(--muted)]">
                          {property.universities?.name ?? "University unavailable"}
                        </span>
                      </div>

                      <h2 className="mt-4 text-3xl font-bold text-[var(--forest)]">
                        {property.name}
                      </h2>
                      <p className="mt-2 text-sm font-medium capitalize text-[var(--muted)]">
                        {property.area}
                        {property.distance_label
                          ? ` · ${property.distance_label}`
                          : ""}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                        Provider
                      </p>
                      <p className="mt-1 font-bold text-[var(--forest)]">
                        {provider?.display_name ?? "Unnamed provider"}
                      </p>
                      <p className="mt-1 text-xs capitalize text-[var(--muted)]">
                        {provider
                          ? providerTypeLabel(provider.provider_type)
                          : "Unknown type"}
                        {" · "}
                        {provider?.verification_status ?? "unknown"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl bg-[var(--paper)] p-5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      Property description
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--forest)]">
                      {property.description}
                    </p>
                  </div>

                  {property.property_images.length > 0 ? (
                    <div className="mt-6">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                        Submitted property photos
                      </p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {[...property.property_images]
                          .sort((a, b) => a.sort_order - b.sort_order)
                          .map((image, index) => (
                            <div
                              key={image.id}
                              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--cream)]"
                            >
                              <div className="relative aspect-[4/3]">
                                <Image
                                  src={adminPropertyImageUrl(image.storage_path)}
                                  alt={image.alt_text || `${property.name} photo ${index + 1}`}
                                  fill
                                  sizes="(min-width: 1024px) 22vw, (min-width: 640px) 50vw, 100vw"
                                  className="object-cover"
                                  unoptimized
                                />
                              </div>
                              <p className="px-3 py-2 text-xs text-[var(--muted)]">
                                {index === 0 ? "Cover photo" : `Photo ${index + 1}`}
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
                      No property photos were submitted with this listing.
                    </div>
                  )}
                </div>

                <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-2">
                  <section>
                    <h3 className="text-lg font-bold text-[var(--forest)]">
                      1. Verify provider
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      Property publication is blocked until the provider is
                      verified.
                    </p>

                    {providerVerified ? (
                      <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
                        Provider verified ✓
                      </div>
                    ) : provider ? (
                      <form action={verifyProvider} className="mt-4 space-y-3">
                        <input
                          type="hidden"
                          name="providerId"
                          value={provider.id}
                        />
                        <textarea
                          name="notes"
                          rows={3}
                          placeholder="Optional verification note"
                          className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 text-sm outline-none focus:border-[var(--emerald)]"
                        />
                        <ActionSubmitButton
                          pendingText="Verifying provider…"
                          className="w-full rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                        >
                          Verify provider
                        </ActionSubmitButton>
                      </form>
                    ) : (
                      <p className="mt-4 text-sm font-semibold text-red-700">
                        Provider information could not be loaded.
                      </p>
                    )}
                  </section>

                  <section>
                    <h3 className="text-lg font-bold text-[var(--forest)]">
                      2. Review property
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      Approving makes the property public. Rejecting returns it
                      to the provider for correction.
                    </p>

                    <form action={approveProperty} className="mt-4 space-y-3">
                      <input
                        type="hidden"
                        name="propertyId"
                        value={property.id}
                      />
                      <textarea
                        name="notes"
                        rows={3}
                        placeholder="Optional approval note"
                        className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 text-sm outline-none focus:border-[var(--emerald)]"
                      />
                      <ActionSubmitButton
                        pendingText="Publishing…"
                        disabled={!providerVerified}
                        className="w-full rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Approve and publish
                      </ActionSubmitButton>
                    </form>

                    <form action={rejectProperty} className="mt-5 space-y-3 border-t border-[var(--border)] pt-5">
                      <input
                        type="hidden"
                        name="propertyId"
                        value={property.id}
                      />
                      <textarea
                        required
                        minLength={5}
                        name="notes"
                        rows={3}
                        placeholder="Reason for rejection (required)"
                        className="w-full resize-y rounded-xl border border-red-200 px-4 py-3 text-sm outline-none focus:border-red-400"
                      />
                      <ActionSubmitButton
                        pendingText="Rejecting…"
                        className="w-full rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700"
                      >
                        Reject property
                      </ActionSubmitButton>
                    </form>
                  </section>

                </div>
              </article>
            );
          })}
        </div>
      )}
      </section>

      <section
        id="property-details"
        aria-labelledby="property-details-title"
        className="mt-12 scroll-mt-28"
      >
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            Property detail applications
          </p>
          <h2
            id="property-details-title"
            className="mt-2 text-3xl font-bold text-[var(--forest)]"
          >
            Agency review and decisions
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Review submitted property information and private photographs, track
            every decision, and retry publication for approved photos if a storage
            operation fails. Property activation and room operations remain
            agency-controlled.
          </p>
        </div>

        {detailQueue.status === "unavailable" ? (
          <div
            role="status"
            className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950"
          >
            Property detail applications are unavailable. Apply the existing
            property-details migration after its required schema and policy
            review.
          </div>
        ) : (
          <>
            <nav
              aria-label="Filter property detail applications"
              className="mt-6 flex flex-wrap gap-2"
            >
              {propertyDetailFilters.map((filter) => (
                <Link
                  key={filter.value}
                  href={propertyDetailQueueUrl(filter.value, 0)}
                  aria-current={
                    selectedDetailStatus === filter.value ? "page" : undefined
                  }
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] ${
                    selectedDetailStatus === filter.value
                      ? "border-[var(--forest)] bg-[var(--forest)] text-white"
                      : "border-[var(--border)] bg-white text-[var(--forest)] hover:border-[var(--emerald)]"
                  }`}
                >
                  {filter.label}
                </Link>
              ))}
            </nav>

            {propertyDetails.length === 0 ? (
              <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center">
                <p className="text-sm text-[var(--muted)]">
                  No applications match this status.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {propertyDetails.map((submission) => {
                  const property = submission.properties;
                  const fields = [
                    ["Description", submission.description],
                    ["Facilities and access", submission.facility_notes],
                    ["Security", submission.security_details],
                    ["Utilities", submission.utility_details],
                    ["Connectivity", submission.connectivity_details],
                  ];
                  const requiredFees = submission.proposed_required_fees;

                  return (
                    <article
                      key={submission.id}
                      id={`property-detail-${submission.id}`}
                      className="overflow-hidden rounded-3xl border border-[var(--border)] bg-white"
                    >
                      <header className="flex flex-col gap-3 border-b border-[var(--border)] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-[var(--emerald)]">
                            Application submitted{" "}
                            <time dateTime={submission.submitted_at ?? undefined}>
                              {adminDate(submission.submitted_at)}
                            </time>
                          </p>
                          <h3 className="mt-2 text-2xl font-bold text-[var(--forest)]">
                            {property?.name ?? "Property"}
                          </h3>
                          <p className="mt-1 text-sm text-[var(--muted)]">
                            {property?.area ?? "Area unavailable"}
                            {" · "}
                            {property?.providers?.display_name ?? "Landlord"}
                          </p>
                        </div>
                        <span
                          className={`inline-flex h-fit rounded-full border px-3 py-1 text-xs font-bold ${propertyDetailStatusClass(submission.status)}`}
                        >
                          {propertyDetailStatusLabel(
                            submission.status,
                            submission.photos_published_at,
                          )}
                        </span>
                      </header>

                      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_0.8fr]">
                        <div className="space-y-4">
                          <dl className="grid gap-3 sm:grid-cols-2">
                            {fields.map(([label, value]) => (
                              <div
                                key={label}
                                className="rounded-2xl bg-[var(--paper)] p-4"
                              >
                                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                                  {label}
                                </dt>
                                <dd className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--forest)]">
                                  {value || "Not provided"}
                                </dd>
                              </div>
                            ))}
                          </dl>

                          <section className="rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-4">
                            <h4 className="text-sm font-bold text-[var(--forest)]">
                              Room and pricing proposal
                            </h4>
                            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                                  Proposed room type
                                </dt>
                                <dd className="mt-1 text-sm text-[var(--forest)]">
                                  {submission.proposed_room_type_name ||
                                    "No room type proposal"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                                  Proposed annual rent
                                </dt>
                                <dd className="mt-1 text-sm text-[var(--forest)]">
                                  {submission.proposed_annual_rent === null
                                    ? "Not provided"
                                    : formatNaira.format(
                                        submission.proposed_annual_rent,
                                      )}
                                </dd>
                              </div>
                            </dl>
                            <h5 className="mt-4 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                              Required fee proposals
                            </h5>
                            {requiredFees.length > 0 ? (
                              <ul className="mt-2 space-y-1">
                                {requiredFees.map((fee, index) => (
                                  <li
                                    key={`${fee.label}-${index}`}
                                    className="flex flex-wrap justify-between gap-2 text-sm text-[var(--forest)]"
                                  >
                                    <span>{fee.label}</span>
                                    <span>{formatNaira.format(fee.amount)}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="mt-2 text-sm text-[var(--muted)]">
                                No required fees proposed.
                              </p>
                            )}
                            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
                              The agency controls final pricing and all physical
                              room inventory.
                            </p>
                          </section>

                          <div>
                            <h4 className="text-sm font-bold text-[var(--forest)]">
                              Selected amenities
                            </h4>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {submission.amenity_ids.length > 0 ? (
                                submission.amenity_ids.map((amenityId) => (
                                  <span
                                    key={amenityId}
                                    className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-semibold text-[var(--forest)]"
                                  >
                                    {amenityDetails.has(amenityId)
                                      ? `${amenityDetails.get(amenityId)?.name} · ${amenityDetails.get(amenityId)?.category}`
                                      : "Unknown amenity"}
                                  </span>
                                ))
                              ) : (
                                <span className="text-sm text-[var(--muted)]">
                                  No catalogue amenities selected.
                                </span>
                              )}
                            </div>
                          </div>

                          {submission.photo_paths.length > 0 ? (
                            <div>
                              <h4 className="text-sm font-bold text-[var(--forest)]">
                                Submitted photographs
                              </h4>
                              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                                These files stay private unless the agency approves
                                this application.
                              </p>
                              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                {submission.photo_paths.map((path, index) => (
                                  <div
                                    key={path}
                                    className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--cream)]"
                                  >
                                    <Image
                                      src={`/admin/property-detail-photos?${new URLSearchParams({
                                        submissionId: submission.id,
                                        path,
                                      }).toString()}`}
                                      alt={`${property?.name ?? "Property"} additional photo ${index + 1}`}
                                      fill
                                      unoptimized
                                      sizes="(min-width: 640px) 25vw, 50vw"
                                      className="object-cover"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          {submission.feedback ? (
                            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                              <h4 className="text-sm font-bold text-amber-950">
                                Latest feedback
                              </h4>
                              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-amber-950">
                                {submission.feedback}
                              </p>
                            </div>
                          ) : null}

                          <details className="rounded-2xl border border-[var(--border)] bg-white p-4">
                            <summary className="cursor-pointer text-sm font-bold text-[var(--forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]">
                              Review history ({submission.review_events.length})
                            </summary>
                            {submission.review_events.length > 0 ? (
                              <ol className="mt-4 space-y-4">
                                {submission.review_events.map((event) => (
                                  <li
                                    key={event.id}
                                    className="border-l-2 border-[var(--gold)] pl-4"
                                  >
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span
                                        className={`rounded-full border px-2.5 py-1 text-xs font-bold ${propertyDetailStatusClass(event.decision)}`}
                                      >
                                        {propertyDetailStatusLabel(
                                          event.decision,
                                          submission.photos_published_at,
                                        )}
                                      </span>
                                      <time
                                        className="text-xs text-[var(--muted)]"
                                        dateTime={event.created_at}
                                      >
                                        {adminDate(event.created_at)}
                                      </time>
                                    </div>
                                    <p className="mt-2 text-xs text-[var(--muted)]">
                                      Reviewed by {event.reviewer_email}
                                    </p>
                                    <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--forest)]">
                                      {event.notes || "No feedback recorded."}
                                    </p>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <p className="mt-3 text-sm text-[var(--muted)]">
                                No review decisions have been recorded.
                              </p>
                            )}
                          </details>
                        </div>

                          {submission.status === "pending_review" ? (
                            <form
                              action={reviewPropertyDetails}
                              className="h-fit rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-4 sm:p-5"
                            >
                              <input
                                type="hidden"
                                name="submissionId"
                                value={submission.id}
                              />
                              <label className="block">
                                <span className="text-sm font-semibold text-[var(--forest)]">
                                  Feedback to landlord
                                </span>
                                <textarea
                                  name="notes"
                                  rows={4}
                                  maxLength={2000}
                                  placeholder="Required when requesting changes or rejecting."
                                  className="mt-2 w-full resize-y rounded-xl border border-[var(--border)] bg-white px-3.5 py-3 text-sm leading-6 outline-none focus:border-[var(--emerald)] focus:ring-2 focus:ring-emerald-100"
                                />
                              </label>
                              <div className="mt-4 grid gap-2">
                                <ActionSubmitButton
                                  name="decision"
                                  value="approved"
                                  pendingText="Approving…"
                                  className="w-full rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                                >
                                  Approve details
                                </ActionSubmitButton>
                                <ActionSubmitButton
                                  name="decision"
                                  value="changes_requested"
                                  pendingText="Returning for changes…"
                                  className="w-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900"
                                >
                                  Request changes
                                </ActionSubmitButton>
                                <ActionSubmitButton
                                  name="decision"
                                  value="rejected"
                                  pendingText="Rejecting…"
                                  className="w-full rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-red-700"
                                >
                                  Reject submission
                                </ActionSubmitButton>
                              </div>
                            </form>
                          ) : submission.status === "approved" &&
                            !submission.photos_published_at ? (
                            <form
                              action={reviewPropertyDetails}
                              className="h-fit rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-4 sm:p-5"
                            >
                              <input
                                type="hidden"
                                name="submissionId"
                                value={submission.id}
                              />
                              <ActionSubmitButton
                                name="decision"
                                value="retry_photos"
                                pendingText="Publishing photos…"
                                className="w-full rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                              >
                                Retry photo publication
                              </ActionSubmitButton>
                            </form>
                          ) : (
                            <p className="h-fit rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-4 text-sm leading-6 text-[var(--muted)]">
                              No further agency action is available for this
                              decision.
                            </p>
                          )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {(detailOffset > 0 || detailQueue.hasMore) && (
              <nav
                aria-label="Property detail application pages"
                className="mt-6 flex items-center justify-between gap-4"
              >
                {detailOffset > 0 ? (
                  <Link
                    href={propertyDetailQueueUrl(
                      selectedDetailStatus,
                      Math.max(
                        0,
                        detailOffset - ADMIN_PROPERTY_DETAIL_PAGE_SIZE,
                      ),
                    )}
                    className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                  >
                    Newer applications
                  </Link>
                ) : (
                  <span />
                )}
                {detailQueue.hasMore ? (
                  <Link
                    href={propertyDetailQueueUrl(
                      selectedDetailStatus,
                      detailOffset + ADMIN_PROPERTY_DETAIL_PAGE_SIZE,
                    )}
                    className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                  >
                    Older applications
                  </Link>
                ) : null}
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
