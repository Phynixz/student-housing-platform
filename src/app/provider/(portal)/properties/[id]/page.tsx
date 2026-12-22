import PropertyNav, { propertyView } from "@/components/portal/PropertyNav";
import ProviderStatement from "@/components/provider/ProviderStatement";
import StayRegister from "@/components/provider/StayRegister";
import RoomSessions from "@/components/provider/RoomSessions";
import PropertyOversight from "@/components/provider/PropertyOversight";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { ReactNode } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import ActionStateForm from "@/components/provider/ActionStateForm";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import DataWarning from "@/components/portal/DataWarning";
import OccupancyBar from "@/components/portal/OccupancyBar";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import ReadOnlyNotice from "@/components/portal/ReadOnlyNotice";
import SectionCard from "@/components/portal/SectionCard";
import StatusPill from "@/components/portal/StatusPill";
import PropertySubmissionProgress from "@/components/provider/PropertySubmissionProgress";
import {
  listingReviewBlocker,
  listingSubmissionBlocker,
} from "@/lib/provider/listing-progress";
import { submitPropertyForReview } from "@/app/provider/properties/actions";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  buildPropertyMetrics,
  getLandlordWorkspace,
} from "@/lib/data/landlord-portal";
import { getPropertyDetailsSubmissions } from "@/lib/data/property-details";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import { propertyImagePublicUrl } from "@/lib/property-images";
import {
  isPubliclyLive,
  publicationStatusMeta,
  verificationStatusMeta,
} from "@/lib/portal-status";

export const metadata: Metadata = {
  title: "Property details",
};

interface PropertyDetailPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    view?: string;
    booking?: string;
    q?: string;
    error?: string;
    message?: string;
  }>;
}

async function PropertyDetailContent({
  params,
  searchParams,
}: PropertyDetailPageProps) {
  const [{ id }, query, { provider }] = await Promise.all([
    params,
    searchParams,
    requireLandlord(),
  ]);

  const view = propertyView(query.view);
  const workspace = await getLandlordWorkspace(provider.id);
  const property = workspace.properties.find((item) => item.id === id);

  if (!property) {
    notFound();
  }

  const detailsResult = await getPropertyDetailsSubmissions(property.id, provider.id);
  const latestDetails =
    detailsResult.status === "available" ? detailsResult.submissions[0] : null;
  const detailsStatus = latestDetails
    ? ({
        draft: { label: "Draft", tone: "neutral" },
        pending_review: { label: "Pending review", tone: "warning" },
        changes_requested: { label: "Changes requested", tone: "warning" },
        approved: { label: "Approved", tone: "positive" },
        rejected: { label: "Rejected", tone: "danger" },
      } as const)[latestDetails.status]
    : null;

  const metrics = buildPropertyMetrics(
    property,
    workspace.payments,
    workspace.inspections,
  );
  const activity = buildActivityEvents(workspace, property.id).slice(0, 8);
  const propertyReviewFeedback = workspace.events.find(
    (event) =>
      event.property_id === property.id &&
      event.action === "property_rejected",
  );
  const publication = publicationStatusMeta(property.publication_status);
  const verification = verificationStatusMeta(property.verification_status);
  const live = isPubliclyLive(property) && property.room_types.length > 0;
  const cover = property.property_images[0];
  const canSubmit = ["draft", "rejected"].includes(property.publication_status);
  const listingBlocker = listingReviewBlocker(property.description, property.property_images.length);
  const photoPublicationPending = latestDetails?.status === "approved" &&
    latestDetails.photo_paths.length > 0 && !latestDetails.photos_published_at;
  const listingSubmissionStatusBlocker = listingSubmissionBlocker({
    detailsAvailable: detailsResult.status === "available",
    detailStatus:
      detailsResult.status === "available"
        ? latestDetails?.status ?? null
        : undefined,
    photoPublicationPending,
  });
  const propertyHref = `/provider/properties/${encodeURIComponent(property.id)}`;
  const rentLabel =
    metrics.roomTypeCount === 0
      ? "Not set"
      : metrics.rentFrom === metrics.rentTo
        ? `${formatCurrency(metrics.rentFrom)} / year`
        : `${formatCurrency(metrics.rentFrom)} – ${formatCurrency(
            metrics.rentTo,
          )} / year`;

  const facts: Array<{ label: string; value: ReactNode }> = [
    {
      label: "University",
      value: property.universities?.name ?? "Not set",
    },
    { label: "Area", value: property.area },
    {
      label: "Landlord-reported physical rooms",
      value:
        detailsResult.status === "unavailable"
          ? "Property details unavailable"
          : !detailsResult.roomCountAvailable
            ? "Room count temporarily unavailable"
            : latestDetails?.reported_physical_room_count == null
              ? "Not provided"
              : `${latestDetails.reported_physical_room_count.toLocaleString("en-NG")} (for agency review)`,
    },
    {
      label: "Distance",
      value: property.distance_label?.trim() || "Not set",
    },
    {
      label: "Listing status",
      value: <StatusPill label={publication.label} tone={publication.tone} />,
    },
    {
      label: "Verification",
      value: (
        <StatusPill label={verification.label} tone={verification.tone} />
      ),
    },
    {
      label: "Rent range",
      value: <span className="portal-tabular">{rentLabel}</span>,
    },
    {
      label: "Added",
      value: <span className="portal-tabular">{formatDate(property.created_at)}</span>,
    },
    {
      label: "Last updated",
      value: (
        <span className="portal-tabular">
          {formatDateTime(property.updated_at)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Link
        href="/provider/properties"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--portal-muted)] transition hover:text-[var(--portal-navy)]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
        >
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        </svg>
        My Properties
      </Link>

      <PageHeader
        eyebrow={property.universities?.name ?? "Property"}
        title={property.name}
        description={`${property.area} · ${
          property.room_types.length
        } room ${property.room_types.length === 1 ? "type" : "types"}`}
        actions={
          <>
            {live ? (
              <Link
                href={`/properties/${property.slug}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)]"
              >
                View public listing
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M7 17 17 7" />
                  <path d="M8 7h9v9" />
                </svg>
              </Link>
            ) : null}
          </>
        }
      />

      <PropertyNav base={propertyHref} view={view}/>
      <DataWarning warnings={workspace.warnings} />

      {query.message ? (
        <p
          role="status"
          className="rounded-xl border border-[var(--portal-line)] bg-white px-4 py-3 text-sm text-[var(--portal-ink)]"
        >
          {query.message}
        </p>
      ) : null}
      {query.error ? (
        <p
          role="alert"
          className="border-l-4 border-[var(--portal-red)] bg-[var(--portal-red-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-red)]"
        >
          {query.error}
        </p>
      ) : null}

    {view==="overview" && <>
      <div className="landlord-opening">
        <div>
          <h2>Room register</h2>
          <p>{metrics.totalRooms ? formatNumber(metrics.occupiedRooms)+" of "+formatNumber(metrics.totalRooms)+" rooms occupied" : "No verified rooms recorded"}</p>
          {metrics.totalRooms>0&&<OccupancyBar value={metrics.occupancyRate} size="sm"/>}
        </div>
        <Link href={propertyHref+"/rooms"} className="landlord-button">View rooms & occupants →</Link>
      </div>
      <div className="landlord-metrics">
        <Link href={propertyHref+"?view=review"}><span>Agency review</span><strong>{detailsStatus?.label ?? publication.label}</strong></Link>
        <Link href={propertyHref+"?view=occupancy"}><span>Rooms with space</span><strong>{formatNumber(metrics.availableRooms)}</strong></Link>
        <Link href={propertyHref+"?view=finance"}><span>Verified revenue</span><strong>{workspace.warnings.some(w=>w==="payments"||w==="room collections")?"Unavailable":formatCurrency(metrics.verifiedRevenue)}</strong></Link>
        <Link href={propertyHref+"?view=requests"}><span>Intervention & repairs</span><strong>Ask agency →</strong></Link>
      </div>
            <div className="grid items-start gap-6 rounded-2xl border border-[var(--portal-line)] bg-white p-5 sm:p-6 md:grid-cols-[minmax(180px,0.45fr)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--portal-sand)]">
          {cover ? (
            <Image
              src={propertyImagePublicUrl(cover.storage_path)}
              alt={cover.alt_text || `${property.name} cover photo`}
              fill
              sizes="(max-width: 1024px) 100vw, 60vw"
              className="object-cover"
              unoptimized
              priority
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <span className="font-serif text-4xl font-semibold text-[var(--portal-navy)]/40">
                {property.name.slice(0, 1).toUpperCase()}
              </span>
            </div>
          )}
        </div>

        <section aria-labelledby="property-facts-title">
          <h2
            id="property-facts-title"
            className="font-serif text-xl font-semibold text-[var(--portal-navy)]"
          >
            Property facts
          </h2>
          <dl className="mt-4 grid grid-cols-1 min-[400px]:grid-cols-2 gap-x-5 gap-y-4 border-y border-[var(--portal-line)] py-4 text-sm">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                  {fact.label}
                </dt>
                <dd className="mt-1 text-[0.8rem] font-medium leading-5 text-[var(--portal-ink)]">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-3 text-xs leading-5 text-[var(--portal-muted)]">
            Operational information is read-only. Property details and
            amenities can be submitted to De Crown Agency for review.
          </p>
        </section>
      </div>
      <Link href={propertyHref+"?view=information"} className="landlord-link">Open listing information →</Link>
    </>}
    {view==="review" && <>
            <PropertySubmissionProgress
        propertyId={property.id}
        description={property.description}
        detailStatus={
          detailsResult.status === "available"
            ? latestDetails?.status ?? null
            : undefined
        }
        photoCount={property.property_images.length}
        photoPublicationPending={photoPublicationPending}
        publicationStatus={property.publication_status}
        verificationStatus={property.verification_status}
        roomTypeCount={property.room_types.length}
        listingAction={canSubmit && latestDetails?.status !== "approved" && !listingBlocker && !listingSubmissionStatusBlocker ? (
          <ActionStateForm action={submitPropertyForReview}>
            <input type="hidden" name="propertyId" value={property.id} />
            <ActionSubmitButton pendingText="Sending listing…" className="min-h-10 rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white hover:bg-[var(--portal-blue)]">
              Submit listing for review
            </ActionSubmitButton>
          </ActionStateForm>
        ) : null}
      />

      {property.publication_status === "rejected" ? (
        <section id="listing-feedback" className="scroll-mt-6 rounded-lg border border-[var(--portal-line)] bg-[var(--portal-amber-soft)] p-4 text-sm">
          <h2 className="font-semibold text-[var(--portal-navy)]">Listing feedback</h2>
          <p className="mt-1 whitespace-pre-line text-[var(--portal-ink)]">{propertyReviewFeedback?.notes?.trim() || "The listing was returned. Contact De Crown Agency for the review notes."}</p>
          {listingBlocker ? <Link className="mt-2 inline-flex font-semibold underline" href={propertyHref + (latestDetails ? "/details#property-photos" : "/images")}>
            Review the photo requirement
          </Link> : null}
        </section>
      ) : null}
      <section id="submission-status" className="scroll-mt-6 rounded-2xl border border-[var(--portal-line)] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[var(--portal-line)] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-[var(--orange-ink)]">
              For agency review
            </p>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[var(--portal-navy)]">
              Details review
            </h2>
            <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">
              Changes to property information require agency approval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/provider/properties/${encodeURIComponent(property.id)}/details`}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
            >
              {latestDetails?.status === "pending_review" ? "View submitted details" : "Open details and photos"}
            </Link>
            {canSubmit ? <Link href={propertyHref + "/edit"} className="inline-flex min-h-10 items-center rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-3.5 text-xs font-semibold text-[var(--portal-navy)] transition hover:border-[var(--portal-line-strong)]">Edit name and location</Link> : null}
          </div>
        </div>
        <div className="pt-4">
        {detailsResult.status === "unavailable" ? (
          <p role="status" className="text-sm leading-6 text-[var(--portal-amber)]">
            Property detail submissions are temporarily unavailable. Please
            try again later or contact De Crown Agency.
          </p>
        ) : latestDetails && detailsStatus ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--portal-ink)]">
                Latest details submission
              </span>
              <StatusPill label={detailsStatus.label} tone={detailsStatus.tone} />
            </div>
            {latestDetails.feedback ? (
              <p className="whitespace-pre-line text-sm leading-6 text-[var(--portal-ink)]">
                <span className="font-semibold">Agency feedback: </span>
                {latestDetails.feedback}
              </p>
            ) : (
              <p className="text-sm leading-6 text-[var(--portal-muted)]">
                {latestDetails.status === "pending_review"
                  ? "De Crown Agency is reviewing your proposed changes."
                  : latestDetails.status === "approved"
                    ? "The latest details were approved by De Crown Agency."
                    : "Open your details to continue your submission."}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm leading-6 text-[var(--portal-muted)]">
            No property details submission yet. Add a description, amenities
            and photos, then save a draft or send it for agency review.
          </p>
        )}
        </div>
      </section>
        <SectionCard
          title="Inspections"
          description="Inspection requests recorded for this property."
        >
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Open
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.openInspections)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Completed
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.completedInspections)}
              </dd>
            </div>
            <div className="rounded-xl bg-[var(--portal-paper)] px-3 py-3">
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Total
              </dt>
              <dd className="portal-tabular mt-1 text-xl font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.totalInspections)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-xs leading-5 text-[var(--portal-muted)]">The agency coordinates and confirms visits. You can follow their progress here.</p>
          {workspace.warnings.includes("inspections") ? <p role="status" className="mt-4 text-sm text-[var(--portal-muted)]">Inspection requests are temporarily unavailable.</p> : workspace.inspections.filter((item) => item.property_id === property.id).length === 0 ? <p className="mt-4 text-sm text-[var(--portal-muted)]">No inspection requests for this property yet.</p> : <ul className="mt-4 space-y-2">{workspace.inspections.filter((item) => item.property_id === property.id).slice(0, 10).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--portal-paper)] px-4 py-3 text-sm"><span>{formatDate(item.preferred_date)} · {item.room_types?.name ?? "Room type not specified"}</span><span className="font-semibold capitalize text-[var(--portal-ink)]">{item.status}</span></li>)}</ul>}
        </SectionCard>
      <div id="property-activity" className="scroll-mt-6">
      <SectionCard
        title="Recent activity for this property"
        description="Derived from inspections, payments, listing decisions and agency assignments."
        action={
          <Link
            href={`/provider/activity?property=${encodeURIComponent(
              property.id,
            )}`}
            className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
          >
            View all activity
          </Link>
        }
      >
        <ActivityFeed
          events={activity}
          showProperty={false}
          emptyLabel="No activity has been recorded for this property yet."
        />
      </SectionCard>

      </div>
    </>}
    {view==="information" && <SectionCard title="Property information" action={<Link className="landlord-link" href={propertyHref+"/details"}>Open details submission →</Link>}>
      <div id="property-information" className="grid gap-5 text-sm">
        <div><h3 className="font-semibold">Current description</h3><p className="mt-1 whitespace-pre-line">{property.description.trim() || "No description provided."}</p></div>
        <div><h3 className="font-semibold">Location</h3><p className="mt-1">{property.area} · {property.universities?.name ?? "University not set"} · {property.distance_label?.trim() || "Distance not set"}</p></div>
        {latestDetails?.description && latestDetails.description!==property.description &&
          <div><h3 className="font-semibold">Latest submission · {detailsStatus?.label}</h3><p className="mt-1 whitespace-pre-line">{latestDetails.description}</p></div>}
        {canSubmit&&<Link href={propertyHref+"/edit"} className="landlord-link">Edit name and location →</Link>}
      </div>
    </SectionCard>}
    {view==="amenities" && <SectionCard title="Amenities" action={<Link className="landlord-link" href={propertyHref+"/details"}>Review details & propose changes →</Link>}>
      <h3 className="text-sm font-semibold">Listed amenities</h3>
      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
        {property.property_amenities.flatMap(row=>row.amenities?.name?[<li className="rounded bg-[var(--portal-sand)] px-3 py-2" key={row.amenities.name}>{row.amenities.name}</li>]:[])}
        {!property.property_amenities.length&&<li>No amenities listed yet.</li>}
      </ul>
      {latestDetails&&<>
        <h3 className="mt-6 border-t border-[var(--portal-line)] pt-4 font-semibold">Latest submission · {detailsStatus?.label}</h3>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          {[["Facilities", latestDetails.facility_notes],["Security",latestDetails.security_details],["Utilities",latestDetails.utility_details],["Connectivity",latestDetails.connectivity_details]].map(([label,value])=>
            <div key={label}><dt className="font-semibold">{label}</dt><dd className="mt-1 whitespace-pre-line">{value?.trim()||"Not provided"}</dd></div>)}
        </dl>
      </>}
    </SectionCard>}
    {view==="photos" && <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>{property.property_images.length} listing photos · {latestDetails?.photo_paths?.length??0} in the latest submission</p>
        <Link href={propertyHref+(latestDetails||!canSubmit?"/details#property-photos":"/images")} className="landlord-link">Manage photos →</Link>
      </div>
            {property.property_images.length > 0 ? (
        <section aria-labelledby="property-gallery-title">
          <div className="border-b border-[var(--portal-line)] pb-3">
            <h2
              id="property-gallery-title"
              className="font-serif text-xl font-semibold text-[var(--portal-navy)]"
            >
              Property photographs
            </h2>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {property.property_images.map((image, index) => (
              <li
                key={image.id}
                className="relative aspect-[4/3] bg-[var(--portal-sand)]"
              >
                <Image
                  src={propertyImagePublicUrl(image.storage_path)}
                  alt={image.alt_text || `${property.name} photo ${index + 1}`}
                  fill
                  sizes="(min-width: 1024px) 25vw, 50vw"
                  className="object-cover"
                  unoptimized
                />
              </li>
            ))}
          </ul>
        </section>
      ) : <p className="text-sm">No published photos for this property yet.</p>}
    </>}
    {view==="occupancy" && <>
      <div className="landlord-opening">
        <div><h2>Room occupancy</h2><p>{formatNumber(metrics.occupiedRooms)} of {formatNumber(metrics.totalRooms)} rooms occupied. Shared rooms can also have available spaces.</p></div>
        <Link href={propertyHref+"/rooms"} className="landlord-button">Open room register →</Link>
      </div>
            <div id="property-rooms" className="scroll-mt-6">
      <SectionCard
        title="Room types"
        description="Verified physical rooms grouped by room type. Open the register for individual capacities."
        bodyClassName="p-0"
      >
        {property.room_types.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[var(--portal-muted)]">
            No room types have been added to this listing yet.
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <div className="portal-table-wrap" role="region" aria-label="Property room types" tabIndex={0}>
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      <th scope="col" className="px-5 py-3">
                        Room type
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Annual rent
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Capacity
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Total
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Occupied
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Available
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Occupancy
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-line)]">
                    {property.room_types.map((room) => {
                      const occupied = room.occupied_count;
                      const rate =
                        room.total_count > 0
                          ? Math.round((occupied / room.total_count) * 100)
                          : 0;

                      return (
                        <tr key={room.id}>
                          <td className="px-5 py-4">
                            <p className="font-semibold text-[var(--portal-ink)]">
                              {room.name}
                            </p>
                            <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                              Updated {formatDate(room.availability_updated_at)}
                            </p>
                          </td>
                          <td className="portal-tabular px-4 py-4 font-medium text-[var(--portal-ink)]">
                            {formatCurrency(room.annual_rent)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-muted)]">
                            {formatNumber(room.capacity)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                            {formatNumber(room.total_count)}
                          </td>
                          <td className="portal-tabular px-4 py-4 text-[var(--portal-ink)]">
                            {formatNumber(occupied)}
                          </td>
                          <td className="portal-tabular px-4 py-4 font-semibold text-[var(--portal-green)]">
                            {formatNumber(room.available_count)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="w-32">
                              <OccupancyBar
                                value={rate}
                                detail={formatPercent(rate)}
                                size="sm"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="divide-y divide-[var(--portal-line)] md:hidden">
              {property.room_types.map((room) => {
                const occupied = room.occupied_count;
                const rate =
                  room.total_count > 0
                    ? Math.round((occupied / room.total_count) * 100)
                    : 0;

                return (
                  <li key={room.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[var(--portal-ink)]">
                          {room.name}
                        </p>
                        <p className="mt-0.5 text-[0.65rem] text-[var(--portal-muted)]">
                          Capacity {formatNumber(room.capacity)} · Updated{" "}
                          {formatDate(room.availability_updated_at)}
                        </p>
                      </div>
                      <p className="portal-tabular text-sm font-semibold text-[var(--portal-navy)]">
                        {formatCurrency(room.annual_rent)}
                      </p>
                    </div>
                    <div className="mt-3">
                      <OccupancyBar
                        value={rate}
                        detail={`${formatPercent(rate)} · ${formatNumber(
                          occupied,
                        )} of ${formatNumber(room.total_count)}`}
                        size="sm"
                      />
                    </div>
                    <p className="mt-2 text-xs text-[var(--portal-muted)]">
                      <span className="font-semibold text-[var(--portal-green)]">
                        {formatNumber(room.available_count)} available
                      </span>{" "}
                      · {formatNumber(occupied)} occupied
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </SectionCard>
      </div>
      <RoomSessions propertyId={property.id}/>
      <ReadOnlyNotice/>
    </>}
    {view==="bookings" && <StayRegister embedded propertyId={property.id} query={query.q}/>}
    {view==="finance" && <>
      <Link className="landlord-link" href={"/provider/reports?property="+property.id}>Payment and occupancy exports →</Link>
              <SectionCard
          title="Revenue"
          description="Payments recorded against this property."
        >
          <p className="portal-tabular text-3xl font-semibold tracking-tight text-[var(--portal-navy)]">
            {formatCurrency(metrics.verifiedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[var(--portal-muted)]">
            Verified revenue · {formatNumber(metrics.verifiedPaymentCount)}{" "}
            {metrics.verifiedPaymentCount === 1 ? "payment" : "payments"}
          </p>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--portal-line)] pt-4">
            <div>
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Pending
              </dt>
              <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
                {formatCurrency(metrics.pendingRevenue)}
              </dd>
            </div>
            <div>
              <dt className="text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                Pending payments
              </dt>
              <dd className="portal-tabular mt-1 text-sm font-semibold text-[var(--portal-ink)]">
                {formatNumber(metrics.pendingPaymentCount)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
            Verified revenue reflects payments confirmed through the platform.
            It is not a payout statement.
          </p>
        </SectionCard>
      <ProviderStatement propertyId={property.id}/>
    </>}
    {view==="requests" && <PropertyOversight id={property.id} booking={query.booking}/>}
    </div>
  );
}

export default function PropertyDetailPage({
  params,
  searchParams,
}: PropertyDetailPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <PropertyDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
