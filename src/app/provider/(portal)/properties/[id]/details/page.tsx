import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { savePropertyDetails } from "@/app/provider/properties/details-actions";
import ActionStateForm from "@/components/provider/ActionStateForm";
import AmenitySelector from "@/components/provider/AmenitySelector";
import PropertyDetailPhotoManager from "@/components/provider/PropertyDetailPhotoManager";
import PropertyRegistrationSteps from "@/components/provider/PropertyRegistrationSteps";
import PropertySubmissionProgress from "@/components/provider/PropertySubmissionProgress";
import RequiredFeeFields from "@/components/provider/RequiredFeeFields";
import ProposedRoomRanges from "@/components/provider/ProposedRoomRanges";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import { requireLandlord } from "@/lib/data/landlord-auth";
import { getEditableProviderProperty } from "@/lib/data/provider-properties";
import {
  getLandlordPropertyDetailReviewHistory,
  getPropertyDetailsSubmissions,
} from "@/lib/data/property-details";
import { getAmenities } from "@/lib/data/amenities";
import { getLandlordProposedRoomRanges } from "@/lib/data/proposed-room-ranges";

interface PropertyDetailsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; message?: string }>;
}

const statusLabels: Record<string, string> = {
  draft: "Draft",
  pending_review: "Pending review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
};

function statusStyle(status: string) {
  if (status === "approved") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (status === "changes_requested" || status === "rejected") {
    return "border-amber-200 bg-amber-50 text-amber-900";
  }
  return "border-[var(--portal-line)] bg-white text-[var(--portal-muted)]";
}

async function PropertyDetailsContent({
  params,
  searchParams,
}: PropertyDetailsPageProps) {
  const [{ id }, query, { provider }] = await Promise.all([
    params,
    searchParams,
    requireLandlord(),
  ]);
  const [property, submissionsResult, amenities] = await Promise.all([
    getEditableProviderProperty(id, provider.id),
    getPropertyDetailsSubmissions(id, provider.id),
    getAmenities(),
  ]);

  if (!property) {
    notFound();
  }

  const reviewHistoryResult =
    await getLandlordPropertyDetailReviewHistory(property.id);
  const submissions =
    submissionsResult.status === "available"
      ? submissionsResult.submissions
      : [];
  const latest = submissions[0] ?? null;
  const roomRanges = submissionsResult.status === "available"
    ? await getLandlordProposedRoomRanges(latest?.id ?? null)
    : { available: false, ranges: [] };
  const isPending = latest?.status === "pending_review";
  const isPublishingPhotos =
    latest?.status === "approved" &&
    latest.photo_paths.length > 0 &&
    !latest.photos_published_at;
  const activeDraft =
    latest && ["draft", "changes_requested"].includes(latest.status)
      ? latest
      : null;
  const source = latest;
  const description =
    source?.description ?? property.description ?? "";
  const facilityNotes = source?.facility_notes ?? "";
  const securityDetails = source?.security_details ?? "";
  const utilityDetails = source?.utility_details ?? "";
  const connectivityDetails = source?.connectivity_details ?? "";
  const selectedAmenityIds =
    source?.amenity_ids ?? property.property_amenities.map((item) => item.amenity_id);
  const latestAmenityNames = amenities
    .filter((amenity) => latest?.amenity_ids.includes(amenity.id))
    .map((amenity) => amenity.name);
  const primaryRoomType = property.room_types[0];
  const proposedRoomTypeName =
    source?.proposed_room_type_name || primaryRoomType?.name || "";
  const proposedAnnualRent =
    source?.proposed_annual_rent ?? primaryRoomType?.annual_rent ?? null;
  const proposedFees =
    source?.proposed_required_fees ??
    primaryRoomType?.property_fees
      .filter((fee) => fee.required)
      .map((fee) => ({ label: fee.label, amount: Number(fee.amount) })) ??
    [];
  const initialPhotoPaths = activeDraft?.photo_paths ?? [];
  const existingPhotoCount = property.property_images.length;
  const isRegistration = property.publication_status === "draft" && activeDraft?.status === "draft" &&
    !activeDraft.reviewed_at && submissionsResult.status === "available" && submissionsResult.roomCountAvailable;

  const draftFields = <><input type="hidden" name="propertyId" value={property.id} />{activeDraft ? <input type="hidden" name="submissionId" value={activeDraft.id} /> : null}</>;
  const proposalFields = (
    <section className="border-y border-[var(--portal-line)] py-6">
                <div className="flex flex-col gap-2 border-b border-[var(--portal-line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--portal-orange)]">
                      {property.name}
                    </p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold text-[var(--portal-navy)]">
                      Property information for review
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--portal-muted)]">
                    Updates go to De Crown Agency.
                  </p>
                </div>

                <div className="mt-6 grid gap-5">
                  <section className="border-y border-[var(--portal-line)] py-5">
                    <h3 className="font-serif text-lg font-semibold text-[var(--portal-navy)]">
                      Physical room count
                    </h3>
                    <p
                      id="reported-physical-room-count-help"
                      className="mt-1 text-xs leading-5 text-[var(--portal-muted)]"
                    >
                      Enter the number of actual physical rooms in the property,
                      not room types or bedspaces. This landlord-reported count
                      is for agency review; it does not create inventory or set
                      availability.
                    </p>
                    <label className="mt-4 block max-w-sm">
                      <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                        Total physical rooms in this property
                      </span>
                      <input
                        required
                        type="number"
                        min="1"
                        max="2147483647"
                        step="1"
                        inputMode="numeric"
                        name="reportedPhysicalRoomCount"
                        defaultValue={source?.reported_physical_room_count ?? ""}
                        aria-describedby="reported-physical-room-count-help"
                        className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
                      />
                    </label>
                    <div className="mt-5">
                      {roomRanges.available ? (
                        <ProposedRoomRanges initialRanges={roomRanges.ranges} />
                      ) : (
                        <p className="text-xs text-[var(--portal-muted)]">
                          Suggested room ranges are unavailable until the database update is installed. You can still submit your room count.
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="border-y border-[var(--portal-line)] py-5">
                    <h3 className="font-serif text-lg font-semibold text-[var(--portal-navy)]">
                      Room type and rent proposal
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                      A room type is a category, not an individual room or
                      bedspace. De Crown Agency reviews the proposed details and
                      controls official inventory, availability, and allocation.
                    </p>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <label>
                        <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                          Room type
                        </span>
                        <input
                          required
                          minLength={2}
                          maxLength={120}
                          name="roomTypeName"
                          defaultValue={proposedRoomTypeName}
                          placeholder="Self-contained room"
                          className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
                        />
                      </label>
                      <label>
                        <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                          Proposed annual rent (₦)
                        </span>
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          name="annualRent"
                          defaultValue={proposedAnnualRent ?? ""}
                          placeholder="250000"
                          className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
                        />
                      </label>
                    </div>
                    <div className="mt-5 border-t border-[var(--portal-line)] pt-4">
                      <RequiredFeeFields initialFees={proposedFees} />
                    </div>
                  </section>

                  <label>
                    <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                      Property description (optional)
                    </span>
                    <textarea
                      name="description"
                      maxLength={4000}
                      rows={5}
                      defaultValue={description}
                      className="w-full resize-y rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm leading-6 text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
                    />
                    <span className="mt-1 block text-xs text-[var(--portal-muted)]">
                      Add this now or leave it blank. Maximum 4,000 characters.
                    </span>
                  </label>

                  <AmenitySelector
                    amenities={amenities}
                    selectedIds={selectedAmenityIds}
                  />

                  <label>
                    <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                      Other facilities or access notes
                    </span>
                    <textarea
                      name="facilityNotes"
                      maxLength={4000}
                      rows={3}
                      defaultValue={facilityNotes}
                      placeholder="Add facilities that are not in the checklist, or explain how shared spaces are used."
                      className="w-full resize-y rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm leading-6 text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
                    />
                  </label>

                  <div className="grid gap-5 sm:grid-cols-3">
                    {[
                      {
                        name: "securityDetails",
                        label: "Security",
                        placeholder: "Describe security features and arrangements.",
                        value: securityDetails,
                      },
                      {
                        name: "utilityDetails",
                        label: "Utilities",
                        placeholder: "Describe water, power and other utilities.",
                        value: utilityDetails,
                      },
                      {
                        name: "connectivityDetails",
                        label: "Connectivity",
                        placeholder: "Describe internet or network availability.",
                        value: connectivityDetails,
                      },
                    ].map((field) => (
                      <label key={field.name}>
                        <span className="mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]">
                          {field.label}
                        </span>
                        <textarea
                          name={field.name}
                          maxLength={2000}
                          rows={4}
                          defaultValue={field.value}
                          placeholder={field.placeholder}
                          className="w-full resize-y rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm leading-6 text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </section>
  );
  const photoControls = activeDraft ? (
                <PropertyDetailPhotoManager
                  propertyId={property.id}
                  submissionId={activeDraft.id}
                  initialPaths={initialPhotoPaths}
                  existingPhotoCount={existingPhotoCount}
                  uploadOnSelect={isRegistration}
                />
              ) : latest?.status === "rejected" ? (
                <p className="rounded-xl border border-[var(--portal-line)] bg-white px-4 py-3 text-sm leading-6 text-[var(--portal-muted)]">
                  Save this correction as a draft first, then add photographs
                  again for the new submission.
                </p>
              ) : (
                <section className="rounded-xl border border-[var(--portal-line)] bg-white p-4 text-sm leading-6 text-[var(--portal-muted)]">
                  Save a draft to add photographs. New photos stay unpublished
                  until the agency approves this submission.
                </section>
              );
  const draftActions = (
    <div className="flex flex-col gap-2 sm:flex-row">
                  <ActionSubmitButton
                    name="intent"
                    value="save"
                    pendingText="Saving draft…"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--portal-line)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
                  >
                    Save draft
                  </ActionSubmitButton>
                  <ActionSubmitButton
                    name="intent"
                    value="submit"
                    pendingText="Submitting for review…"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
                  >
                    Submit details for review
                  </ActionSubmitButton>
                </div>
  );

  return (
    <div className="space-y-6">
      <Link
        href={`/provider/properties/${encodeURIComponent(property.id)}`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--portal-muted)] transition hover:text-[var(--portal-navy)]"
      >
        <span aria-hidden="true">←</span> Back to {property.name}
      </Link>

      <PageHeader
        title={isRegistration ? "Finish registering " + property.name : "Details and photos"}
        description={isRegistration ? "Your information is saved. Add photos and review the draft before sending it." : "Manage the information and photographs submitted to De Crown Agency."}
      />

      {query.message ? (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {query.message}
        </p>
      ) : null}
      {query.error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {query.error}
        </p>
      ) : null}

      {!isRegistration ? <PropertySubmissionProgress
        propertyId={property.id}
        description={property.description}
        current="details"
        detailStatus={
          submissionsResult.status === "available"
            ? latest?.status ?? null
            : undefined
        }
        photoCount={property.property_images.length}
        photoPublicationPending={isPublishingPhotos}
        publicationStatus={property.publication_status}
        verificationStatus={property.verification_status}
        roomTypeCount={property.room_types.length}
      /> : null}

      {submissionsResult.status === "unavailable" ? (
        <section
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950"
        >
          <h2 className="font-semibold">Property details are temporarily unavailable</h2>
          <p className="mt-1">
            Check again later or contact De Crown Agency for assistance.
          </p>
        </section>
      ) : (
        <>
          {!submissionsResult.roomCountAvailable ? (
            <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
              <h2 className="font-semibold">Property detail editing is temporarily unavailable</h2>
              <p className="mt-1">
                You can still view the existing details. Contact De Crown Agency
                if you need to update the room count.
              </p>
            </section>
          ) : null}
          {latest ? (
            <section
              aria-label="Latest agency review"
              className="grid gap-4 border-l-4 border-[var(--portal-orange)] bg-white py-4 pl-5 pr-4 sm:grid-cols-[1fr_auto] sm:items-start"
            >
              <div>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-[var(--portal-navy)]">
                  Details review
                </h2>
                {latest.feedback ? (
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--portal-muted)]">
                    Agency feedback: {latest.feedback}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-[var(--portal-muted)]">
                    {isPending
                      ? "Your details are with De Crown Agency for review."
                      : isPublishingPhotos
                        ? "Your details are approved. The agency is completing photo publication."
                      : latest.status === "approved"
                        ? "These details have been approved by De Crown Agency."
                        : "Save your edits as a draft or send them for review."}
                  </p>
                )}
              </div>
              <span
                className={`inline-flex h-fit items-center rounded-full border px-3 py-1.5 text-xs font-semibold ${statusStyle(
                  latest.status,
                )}`}
              >
                {statusLabels[latest.status] ?? latest.status}
              </span>
            </section>
          ) : null}

          {latest && !activeDraft && latest.photo_paths.length > 0 ? (
            <PropertyDetailPhotoManager
              propertyId={property.id}
              submissionId={latest.id}
              initialPaths={latest.photo_paths}
              existingPhotoCount={property.property_images.length}
              readOnly
            />
          ) : null}

          {isPublishingPhotos ? (
            <section role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
              Your details are approved, but the photos are still being published.
              De Crown Agency must complete publication before you can start another submission.
            </section>
          ) : isPending ? (
            <section className="border-y border-[var(--portal-line)] py-5">
              <h2 className="font-serif text-xl font-semibold text-[var(--portal-navy)]">
                Submitted for review
              </h2>
              <p className="text-sm leading-6 text-[var(--portal-muted)]">
                You can make corrections after the agency requests changes.
                Approved property details remain the public version while this
                submission is under review.
              </p>
              <dl className="mt-5 grid gap-x-8 sm:grid-cols-2">
                {[
                  ["Description", latest.description],
                  [
                    "Landlord-reported total physical rooms",
                    latest.reported_physical_room_count === undefined
                      ? "Unavailable until the room-count database update is configured"
                      : latest.reported_physical_room_count === null
                      ? "Not provided"
                      : `${latest.reported_physical_room_count.toLocaleString("en-NG")} (reported for agency review)`,
                  ],
                  [
                    "Room type proposal",
                    latest.proposed_room_type_name || "Not provided",
                  ],
                  [
                    "Proposed annual rent",
                    latest.proposed_annual_rent === null
                      ? "Not provided"
                      : `₦${Number(latest.proposed_annual_rent).toLocaleString("en-NG")}`,
                  ],
                  [
                    "Required fees",
                    latest.proposed_required_fees.length
                      ? latest.proposed_required_fees
                          .map((fee) => `${fee.label}: ₦${Number(fee.amount).toLocaleString("en-NG")}`)
                          .join(" · ")
                      : "None provided",
                  ],
                  [
                    "Amenities",
                    latestAmenityNames.length
                      ? latestAmenityNames.join(", ")
                      : "None selected",
                  ],
                  ["Facilities", latest.facility_notes],
                  ["Security", latest.security_details],
                  ["Utilities", latest.utility_details],
                  ["Connectivity", latest.connectivity_details],
                ].map(([label, value]) => (
                  <div key={label} className="border-b border-[var(--portal-line)] py-3.5">
                    <dt className="text-xs font-bold uppercase tracking-wide text-[var(--portal-muted)]">
                      {label}
                    </dt>
                    <dd className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--portal-ink)]">
                      {value || "Not provided"}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : (
            isRegistration ? (
              <PropertyRegistrationSteps action={savePropertyDetails} startAt={4} fields={draftFields} steps={[
                { title: "Add property photos", description: "Include at least one photo for the final listing. The agency reviews these photos with your details.", content: photoControls },
                { title: "Review and send your details", content: (
                  <div className="space-y-4">
                    <dl className="divide-y divide-[var(--portal-line)] rounded-lg border border-[var(--portal-line)] px-4">
                      {[
                        ["Property", property.name], ["Location", property.area], ["Reported rooms", activeDraft?.reported_physical_room_count ?? "Unavailable"], ["Proposed room type", proposedRoomTypeName], ["Proposed annual rent", proposedAnnualRent == null ? "Unavailable" : "NGN " + Number(proposedAnnualRent).toLocaleString("en-NG")],
                      ].map(([label, value]) => <div key={label} className="grid grid-cols-2 gap-3 py-2.5 text-sm"><dt className="text-[var(--portal-muted)]">{label}</dt><dd>{value}</dd></div>)}
                    </dl>
                    <details className="rounded-lg border border-[var(--portal-line)] px-4 py-3">
                      <summary className="cursor-pointer text-sm font-semibold text-[var(--portal-navy)]">Check or edit saved details and amenities</summary>
                      {proposalFields}
                    </details>
                    <p className="text-sm leading-6 text-[var(--portal-muted)]">Send your details and photos once. The agency will review them, verify your account, and publish the listing when it is ready. You can check progress on your property page.</p>
                  </div>
                ) },
              ]} actions={draftActions} />
            ) : (
              <ActionStateForm action={savePropertyDetails} preventPendingPhotoChanges className="space-y-6">
                <fieldset disabled={!submissionsResult.roomCountAvailable} className="space-y-6">
                  {draftFields}
                  {proposalFields}
                  {photoControls}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--portal-line)] pt-4">
                    <p className="text-sm text-[var(--portal-muted)]">Sending the details starts an agency review.</p>
                    {draftActions}
                  </div>
                </fieldset>
              </ActionStateForm>
            )
          )}

          {reviewHistoryResult.status === "unavailable" ? (
            <p
              role="status"
              className="border-t border-[var(--portal-line)] pt-4 text-sm leading-6 text-[var(--portal-muted)]"
            >
              Detailed review history is not available until the landlord review
              history database function is configured.
            </p>
          ) : reviewHistoryResult.events.length > 0 ? (
            <section className="border-t border-[var(--portal-line)] pt-5">
              <h2 className="font-serif text-xl font-semibold text-[var(--portal-navy)]">
                Review decisions and feedback
              </h2>
              <ol className="mt-4 divide-y divide-[var(--portal-line)]">
                {reviewHistoryResult.events.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[var(--portal-ink)]">
                        {statusLabels[event.decision] ?? event.decision}
                      </p>
                      {event.notes ? (
                        <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--portal-muted)]">
                          {event.notes}
                        </p>
                      ) : null}
                    </div>
                    <time
                      dateTime={event.created_at}
                      className="shrink-0 text-xs text-[var(--portal-muted)]"
                    >
                      {new Date(event.created_at).toLocaleString("en-NG")}
                    </time>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {submissions.length > 1 ? (
            <section className="border-t border-[var(--portal-line)] pt-5">
              <h2 className="font-serif text-xl font-semibold text-[var(--portal-navy)]">
                Previous submissions
              </h2>
              <ul className="mt-4 divide-y divide-[var(--portal-line)]">
                {submissions.slice(1).map((submission) => (
                  <li
                    key={submission.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="text-sm font-medium text-[var(--portal-ink)]">
                      {statusLabels[submission.status] ?? submission.status}
                      {submission.feedback ? (
                        <span className="mt-1 block whitespace-pre-line text-sm font-normal leading-5 text-[var(--portal-muted)]">
                          Agency feedback: {submission.feedback}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-[var(--portal-muted)]">
                      Updated {new Date(submission.updated_at).toLocaleDateString("en-NG")}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

    </div>
  );
}

export default function PropertyDetailsPage(props: PropertyDetailsPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertyDetailsContent {...props} />
    </Suspense>
  );
}
