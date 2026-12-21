import AdminPropertyEvidence, { AdminAmenityGroups, AdminEvidencePhotos } from "@/components/admin/AdminPropertyEvidence";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminStatus from "@/components/admin/AdminStatus";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import Link from "next/link";

import {
  approveProperty,
  rejectProperty,
  reviewPropertyDetails,
  verifyProvider,
  verifyProviderForSubmission,
} from "@/app/admin/reviews/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import {
  getPendingPropertyReviews,
  getListingDetailStatuses,
  requireAdmin,
  getPendingProviderVerifications,
} from "@/lib/data/admin";
import {
  ADMIN_PROPERTY_DETAIL_PAGE_SIZE,
  getAdminPropertyDetailSubmissions,
  type PropertyDetailReviewFilter,
} from "@/lib/data/property-details";
import { getAmenities } from "@/lib/data/amenities";
import { listingReviewRequirements, listingSubmissionBlocker } from "@/lib/provider/listing-progress";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import AdminProposalRooms from "@/components/admin/AdminProposalRooms";

interface AdminReviewContentProps {
  searchParams: Promise<{
    error?: string;
    feedbackSection?: string;
    message?: string;
    detailStatus?: string | string[];
    detailOffset?: string | string[];
    queue?: string;
    record?: string;
    propertyId?: string;
  }>;
}

const reviewQueues = [
  { id: "property-details", label: "Property submissions" },
  { id: "properties", label: "Listing reviews" },
  { id: "providers", label: "Landlords" },
] as const;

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
  propertyId?: string,
) {
  const query = new URLSearchParams({ queue: "property-details" });
  if (propertyId) query.set("propertyId", propertyId);
  if (status !== "all") query.set("detailStatus", status);
  if (offset > 0) query.set("detailOffset", String(offset));
  const queryString = query.toString();
  return `${queryString ? `/admin/reviews?${queryString}` : "/admin/reviews"}#property-details`;
}

function adminDate(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Date unavailable";
  return `${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

function LandlordReview({ submissionId, verificationStatus }: { submissionId: string; verificationStatus?: string }) {
  if (verificationStatus === "verified") return <p className="admin-review-verified">Landlord verified</p>;
  if (!verificationStatus) return <p role="status" className="admin-review-warning">Landlord information is unavailable. Refresh before continuing.</p>;
  return <form action={verifyProviderForSubmission} className="admin-review-landlord">
    <div><strong>Landlord verification</strong><p>Confirm the landlord account before publishing this property.</p></div>
    <input type="hidden" name="submissionId" value={submissionId} />
    <ActionSubmitButton pendingText="Verifying…" className="admin-row-action">Verify landlord</ActionSubmitButton>
  </form>;
}

export default async function AdminReviewContent({
  searchParams,
}: AdminReviewContentProps) {
  const staff = await requireAdmin("/admin/reviews");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Review queues" />;
  }

  const params = await searchParams;
  const currentQueue = reviewQueues.find(({ id }) => id === params.queue)?.id ??
    "property-details";
  const propertyId = typeof params.propertyId === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.propertyId) ? params.propertyId : undefined;
  const requestedDetailStatus = Array.isArray(params.detailStatus)
    ? params.detailStatus[0]
    : params.detailStatus;
  const requestedDetailOffset = Array.isArray(params.detailOffset)
    ? params.detailOffset[0]
    : params.detailOffset;
  const selectedDetailStatus =
    propertyDetailFilters.find((filter) => filter.value === requestedDetailStatus)
      ?.value ?? (!params.queue && !params.record ? "pending_review" : "all");
  const parsedDetailOffset =
    requestedDetailOffset && /^\d{1,8}$/.test(requestedDetailOffset)
      ? Number(requestedDetailOffset)
      : 0;
  const detailOffset = Number.isSafeInteger(parsedDetailOffset)
    ? Math.floor(parsedDetailOffset / ADMIN_PROPERTY_DETAIL_PAGE_SIZE) *
      ADMIN_PROPERTY_DETAIL_PAGE_SIZE
    : 0;
  const [properties, providersToVerify, detailQueue, amenities] =
    await Promise.all([
      getPendingPropertyReviews(),
      getPendingProviderVerifications(),
      currentQueue === "property-details" ? getAdminPropertyDetailSubmissions(selectedDetailStatus, detailOffset, propertyId) : null,
      currentQueue === "property-details" ? getAmenities() : [],
    ]);
  const propertyDetails =
    detailQueue?.status === "available" ? detailQueue.submissions : [];
  const listingDetails = currentQueue === "properties"
    ? await getListingDetailStatuses(properties.map((property) => property.id))
    : new Map();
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
    <div className="admin-page admin-property-review">
      <AdminPageHeading title="Property review">
        Review the property, check the landlord, and make a decision in one place.
      </AdminPageHeading>
      <nav className="admin-review-queues" aria-label="Review queues">
        {reviewQueues.map(({ id, label }) => (
          <Link key={id} href={"/admin/reviews?queue=" + id} aria-current={id === currentQueue ? "page" : undefined}>
            {label}
            {id === "properties" ? <span>{properties.length}</span> : id === "providers" ? <span>{providersToVerify.length}</span> : null}
          </Link>
        ))}
      </nav>

      {params.feedbackSection !== "property-details" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

      {currentQueue === "properties" ? (
      <section id="properties" aria-labelledby="properties-title" className="admin-section">
        <h2 id="properties-title">Listing submissions</h2>
        <p className="admin-section-description">Inspect listing evidence and provider verification before making a publication decision.</p>
        <AdminRecordTable key="properties" workspace selectedRecord={params.record} label="Listing submissions" columns={["Property", "Institution", "Provider", "Last updated", "Review", "Issues to check"]}
          searchLabel="Search property, location, institution or provider" empty="No listings are waiting for a publication decision."
          records={properties.map((property) => {
            const provider = property.providers;
            const providerVerified = provider?.verification_status === "verified";
            const institution = property.universities?.name ?? "Unavailable";
            const providerName = provider?.display_name ?? "Unnamed provider";
            const missing = listingReviewRequirements(property.description, property.property_images.length);
            const details = listingDetails.get(property.id);
            const detailBlocker = listingSubmissionBlocker({
              detailsAvailable: listingDetails.has(property.id),
              detailStatus: details?.status,
              photoPublicationPending: Boolean(details?.photo_paths.length && !details.photos_published_at),
            });
            const issues = [!providerVerified && "Provider verification", !property.room_types.length && "No room types", detailBlocker && "Property details not ready", missing.photos && "No photos"].filter(Boolean);
            return {
              id: property.id,
              title: property.name,
              searchable: [property.name, property.area, institution, providerName].join(" "),
              cells: [<span key="property">{property.name}<small>{property.area}</small></span>, institution, providerName, adminDate(property.updated_at), <AdminStatus key="status" tone="pending">Pending review</AdminStatus>, issues.length ? issues.join(", ") : "None flagged"],
              detail: (<article className="admin-listing-evidence">
                <div className="space-y-3">
                  <a href="#listing-decision" className="admin-review-jump">Go to publication decision &darr;</a>
                  <AdminPropertyEvidence showPayments={staff?.role === "owner"} property={property} />
                </div>

                <div id="listing-decision" className="admin-evidence-decisions">
                  <section>
                    <h3 className="text-lg font-bold text-[var(--forest)]">
                      Provider verification
                    </h3>
                    {providerVerified ? (
                      <div className="mt-2"><AdminStatus tone="positive">Verified</AdminStatus></div>
                    ) : provider ? (
                      <form action={verifyProvider} className="mt-4 space-y-3">
                        <input type="hidden" name="providerId" value={provider.id} />
                        <p className="text-sm text-[var(--muted)]">Verify this provider to enable publication.</p>
                        <textarea
                          name="notes"
                          rows={3}
                          aria-label="Optional verification note"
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
                      Publication decision
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                      The listing appears on the public site only when it has a room type. Rejection returns it for correction.
                    </p>
                    {detailBlocker ? (
                      <p role="status" className="mt-2 text-sm font-semibold text-amber-900">{detailBlocker}</p>
                    ) : null}
                    {missing.photos ? (
                      <p role="status" className="mt-2 text-sm font-semibold text-amber-900">
                        Return this listing for correction: {[
                          missing.photos && "at least one photo is required",
                        ].filter(Boolean).join("; ")}.
                      </p>
                    ) : null}

                    <form action={approveProperty} className="mt-4 space-y-3">
                      <input
                        type="hidden"
                        name="propertyId"
                        value={property.id}
                      />
                      <textarea
                        name="notes"
                        rows={2}
                        aria-label="Optional approval note"
                        placeholder="Optional approval note"
                        className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 text-sm outline-none focus:border-[var(--emerald)]"
                      />
                      <ActionSubmitButton
                        pendingText="Publishing…"
                        disabled={!providerVerified || Boolean(detailBlocker) || missing.photos}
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
                        rows={2}
                        aria-label="Reason for rejection"
                        placeholder="Reason for rejection (required)"
                        className="w-full resize-y rounded-xl border border-red-200 px-4 py-3 text-sm outline-none focus:border-red-400"
                      />
                      <ActionSubmitButton
                        confirmMessage="Reject this property listing and return it to the provider?" pendingText="Rejecting…"
                        className="w-full rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-red-700"
                      >
                        Reject property
                      </ActionSubmitButton>
                    </form>
                  </section>

                </div>
              </article>),
            };
          })} />
      </section>
      ) : currentQueue === "property-details" ? (
      <section
        id="property-details"
        aria-labelledby="property-details-title"
        className="admin-section"
      >
        <div>
          <h2
            id="property-details-title"

          >
            Property submissions
          </h2>
          <p className="admin-section-description">
            Review photos, pricing and the landlord before approving details. Publication requires a separate decision.
          </p>
        </div>

        {propertyId ? <Link href={propertyDetailQueueUrl(selectedDetailStatus, 0)} className="admin-review-jump">Clear property filter</Link> : null}
        {params.feedbackSection === "property-details" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

        {detailQueue?.status !== "available" ? (
          <div
            role="status"
            className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950"
          >
            Property detail records are unavailable in this environment.
          </div>
        ) : (
          <>
            <nav
              aria-label="Filter property detail submissions"
              className="mt-6 flex flex-wrap gap-2"
            >
              {propertyDetailFilters.map((filter) => (
                <Link
                  key={filter.value}
                  href={propertyDetailQueueUrl(filter.value, 0, propertyId)}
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

            <AdminRecordTable key="property-details" workspace selectedRecord={params.record} label="Property detail submissions" columns={["Property", "Institution", "Provider", "Submitted", "Review"]}
              empty="No submissions on this page match this status." records={propertyDetails.map((submission) => {
                  const property = submission.properties;
                  const fields = [
                    ["Description", submission.description],
                    ["Facilities and access", submission.facility_notes],
                    ["Security", submission.security_details],
                    ["Utilities", submission.utility_details],
                    ["Connectivity", submission.connectivity_details],
                  ];
                  const requiredFees = submission.proposed_required_fees;

                  return {
                    id: submission.id,
                    title: property?.name ?? "Property",
                    cells: [<span key="property">{property?.name ?? "Property"}<small>{property?.area ?? "Area unavailable"}</small></span>, property?.universities?.name ?? "Unavailable", property?.providers?.display_name ?? "Unnamed provider", adminDate(submission.submitted_at), <AdminStatus key="decision" tone={submission.status === "approved" && submission.photos_published_at ? "positive" : submission.status === "rejected" ? "negative" : "pending"}>{propertyDetailStatusLabel(submission.status, submission.photos_published_at)}</AdminStatus>],
                    detail: (
                    <article
                      key={submission.id}
                      id={`property-detail-${submission.id}`}
                      className="admin-detail-evidence"
                    >
                      <header className="mb-4 border-b border-[var(--border)] pb-3">
                        <div>
                          <p className="admin-review-facts">
                            {property?.area ?? "Area unavailable"}
                            {" · "}
                            {property?.providers?.display_name ?? "Landlord"}
                            {submission.status === "pending_review" || (submission.status === "approved" && (!submission.photos_published_at || property?.publication_status !== "published")) ? (
                              <a className="admin-review-jump" href="#detail-decision">Review actions &darr;</a>
                            ) : null}
                          </p>
                          {property ? (
                            <div className="mt-3 text-xs leading-5 text-[var(--muted)]">
                              <Link href={"/admin/clients?record=" + encodeURIComponent(submission.provider_id)} className="font-semibold text-[var(--emerald)] underline underline-offset-4">Open client account</Link>
                              <p>
                                Listing status:{" "}
                                <span className="capitalize">
                                  {property.publication_status.replaceAll("_", " ")}
                                </span>
                                {" · "}
                                Property verification:{" "}
                                <span className="capitalize">
                                  {property.verification_status.replaceAll("_", " ")}
                                </span>
                              </p>
                              <p className="font-semibold">
                                {property.publication_status === "published" &&
                                property.verification_status === "verified"
                                  ? "Published and verified"
                                  : "Not public"}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      </header>

                      <div className="admin-listing-evidence">
                        <div className="space-y-4">
                          <section className="admin-review-evidence-section">
                          <h3>Property description and feature notes</h3>
                          <dl className="admin-review-definition">
                            {fields.map(([label, value]) => (
                              <div
                                key={label}
                                className="min-w-0"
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
                          </section>

                          <section className="admin-review-evidence-section">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-[var(--forest)]">
                                Room and pricing proposal
                              </h4>
                              <Link href={"/admin/inventory?propertyId=" + encodeURIComponent(submission.property_id) + "#rooms"} className="admin-row-action text-xs">
                                View registered rooms
                              </Link>
                            </div>
                            <dl className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--paper)] px-3 py-3">
                              <dt className="text-xs font-semibold text-[var(--muted)]">Landlord-reported physical rooms</dt>
                              <dd className="mt-1 font-serif text-xl tabular-nums text-[var(--forest)]">
                                {submission.reported_physical_room_count === undefined
                                  ? "Count unavailable"
                                  : submission.reported_physical_room_count === null
                                  ? "Not provided"
                                  : submission.reported_physical_room_count.toLocaleString("en-NG")}
                              </dd>
                              <dd className="mt-1 text-xs leading-5 text-[var(--muted)]">
                                {submission.reported_physical_room_count === undefined
                                  ? "The room count is temporarily unavailable."
                                  : "The agency confirms room numbers and capacity when publishing."}
                              </dd>
                            </dl>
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
                          </section>

                          <AdminAmenityGroups amenities={submission.amenity_ids.map((id) => amenityDetails.get(id) ?? { name: "Unrecognized catalogue entry", category: "Other" })} />
                          <AdminEvidencePhotos submitted photos={submission.photo_paths.map((path, index) => ({
                            id: path,
                            src: "/admin/property-detail-photos?" + new URLSearchParams({ submissionId: submission.id, path }),
                            alt: (property?.name ?? "Property") + " photo " + (index + 1),
                          }))} />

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
                            <div className="space-y-3">
                            <LandlordReview submissionId={submission.id} verificationStatus={property?.providers?.verification_status} />
                            <form
                              id="detail-decision"
                              action={reviewPropertyDetails}
                              className="admin-card h-fit p-4 sm:p-5"
                            >
                              <div className="mb-4 border-b border-[var(--border)] pb-3">
                                <h3 className="font-serif text-xl text-[var(--forest)]">Property details decision</h3>
                                <p className="mt-1 text-sm leading-5 text-[var(--muted)]">Approve the submitted details or send feedback. Publishing the listing requires a separate decision.</p>
                              </div>
                              <input
                                type="hidden"
                                name="submissionId"
                                value={submission.id}
                              />
                              <input type="hidden" name="detailStatus" value={selectedDetailStatus} />
                              <input type="hidden" name="detailOffset" value={detailOffset} />
                              <input type="hidden" name="reviewPropertyId" value={submission.property_id} />
                              {propertyId ? <input type="hidden" name="propertyId" value={propertyId} /> : null}

                              <AdminProposalRooms publication={false} ranges={submission.proposed_room_ranges} savedCodes={submission.admin_room_codes} published={property?.publication_status === "published"} />
                              <label className="block">
                                <span className="text-sm font-semibold text-[var(--forest)]">
                                  Feedback to landlord
                                </span>
                                <textarea
                                  name="notes"
                                  rows={4}
                                  maxLength={2000}
                                  placeholder="Required when requesting changes or rejecting."
                                  className="mt-2 w-full resize-y rounded-lg border border-[var(--control-border)] bg-white px-3.5 py-3 text-sm leading-6"
                                />
                              </label>
                              <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
                                <ActionSubmitButton
                                  name="decision"
                                  value={property?.providers?.verification_status === "verified" ? "approved" : "verify_and_approve"}
                                  disabled={!property?.providers?.verification_status}
                                  pendingText="Approving…"
                                  className="col-span-full min-h-11 rounded-lg bg-[var(--forest)] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[var(--admin-action)]"
                                >
                                  {property?.providers?.verification_status === "verified" ? "Approve details" : "Verify landlord and approve details"}
                                </ActionSubmitButton>
                                <ActionSubmitButton
                                  name="decision"
                                  value="changes_requested"
                                  pendingText="Returning for changes…"
                                  className="min-h-11 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900"
                                >
                                  Request changes
                                </ActionSubmitButton>
                                <ActionSubmitButton
                                  name="decision"
                                  value="rejected" confirmMessage="Reject this property submission?"
                                  pendingText="Rejecting…"
                                  className="min-h-11 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm font-semibold text-red-700"
                                >
                                  Reject submission
                                </ActionSubmitButton>
                              </div>
                            </form>
                            </div>
                          ) : submission.status === "approved" && property &&
                          (!submission.photos_published_at || ["draft", "rejected", "pending_review"].includes(property.publication_status) || Boolean(submission.proposed_room_ranges?.length)) ? (
                            <div className="space-y-3">
                            <LandlordReview submissionId={submission.id} verificationStatus={property.providers?.verification_status} />
                            <form
                              id="detail-decision"
                              action={reviewPropertyDetails}
                              className="admin-card h-fit p-4 sm:p-5"
                            >
                              <h3 className="font-serif text-xl text-[var(--forest)]">Finish publication</h3>
                              <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
                                {submission.photos_published_at ? "The approved details and photos are ready to publish." : "The details are approved. Finish processing the photos and publish the listing here."}
                              </p>
                              <input
                                type="hidden"
                                name="submissionId"
                                value={submission.id}
                              />
                              <input type="hidden" name="detailStatus" value={selectedDetailStatus} />
                              <input type="hidden" name="detailOffset" value={detailOffset} />
                              <input type="hidden" name="reviewPropertyId" value={submission.property_id} />
                              {propertyId ? <input type="hidden" name="propertyId" value={propertyId} /> : null}
                              <AdminProposalRooms ranges={submission.proposed_room_ranges} savedCodes={submission.admin_room_codes} published={property.publication_status === "published"} />
                              <ActionSubmitButton
                                name="decision"
                                value="publish_listing"
                                disabled={property.providers?.verification_status !== "verified"}
                                pendingText="Publishing listing…"
                                className="mt-4 min-h-11 w-full rounded-lg bg-[var(--forest)] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[var(--admin-action)]"
                              >
                                {submission.photos_published_at ? "Publish approved listing" : "Publish photos and listing"}
                              </ActionSubmitButton>
                            </form>
                            </div>
                          ) : (
                            <section className="admin-review-evidence-section">
                              <h3>Details decision</h3>
                              <p className="mt-2 text-sm font-semibold text-[var(--forest)]">{propertyDetailStatusLabel(submission.status, submission.photos_published_at)}</p>
                              {submission.reviewed_at ? <p className="mt-1 text-sm text-[var(--muted)]">Reviewed {adminDate(submission.reviewed_at)}</p> : null}
                            </section>
                          )}
                      </div>
                    </article>
                    ),
                  };
                })} />
                <p className="mt-3 text-sm text-[var(--muted)]">Page {Math.floor(detailOffset / ADMIN_PROPERTY_DETAIL_PAGE_SIZE) + 1} &middot; {propertyDetails.length} submissions shown</p>

            {(detailOffset > 0 || detailQueue.hasMore) && (
              <nav
                aria-label="Property detail pages"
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
                      propertyId,
                    )}
                    className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                  >
                    Newer submissions
                  </Link>
                ) : (
                  <span />
                )}
                {detailQueue.hasMore ? (
                  <Link
                    href={propertyDetailQueueUrl(
                      selectedDetailStatus,
                      detailOffset + ADMIN_PROPERTY_DETAIL_PAGE_SIZE,
                      propertyId,
                    )}
                    className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--forest)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                  >
                    Older submissions
                  </Link>
                ) : null}
              </nav>
            )}
          </>
        )}
      </section>
      ) : (
      <section id="providers" aria-labelledby="providers-title" className="admin-section">
        <h2 id="providers-title">Provider verification</h2>
        <p className="admin-section-description">Review landlord, agent and property manager accounts awaiting verification.</p>
        <AdminRecordTable key="providers" workspace selectedRecord={params.record} label="Provider verification queue" columns={["Provider", "Type", "Registered", "Verification"]}
          searchLabel="Search provider name or type" empty="No provider accounts are waiting for verification."
          records={providersToVerify.map((provider) => ({
            id: provider.id,
            title: provider.display_name ?? "Unnamed provider",
            searchable: [provider.display_name, providerTypeLabel(provider.provider_type)].join(" "),
            cells: [provider.display_name ?? "Unnamed provider", <span key="type" className="capitalize">{providerTypeLabel(provider.provider_type)}</span>, adminDate(provider.created_at), <AdminStatus key="verification" tone="pending">{provider.verification_status}</AdminStatus>],
            detail: (<form action={verifyProvider} className="max-w-lg space-y-3">
                  <input type="hidden" name="providerId" value={provider.id} />
                  <textarea
                    name="notes"
                    rows={2}
                    aria-label="Optional verification note"
                          placeholder="Optional verification note"
                    className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 text-sm outline-none focus:border-[var(--emerald)]"
                  />
                  <ActionSubmitButton
                    pendingText="Verifying provider…"
                    className="w-full rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-bold text-white"
                  >
                    Verify {provider.provider_type === "agent" ? "agent" : "provider"}
                  </ActionSubmitButton>
                </form>),
          }))} />
      </section>
      )}
    </div>
  );
}
