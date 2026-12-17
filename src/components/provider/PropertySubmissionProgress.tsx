import Link from "next/link";
import type { ReactNode } from "react";

import StatusPill from "@/components/portal/StatusPill";
import RefreshReviewStatus from "@/components/provider/RefreshReviewStatus";
import type { PropertyDetailsStatus } from "@/lib/data/property-details";
import { detailsReviewMeta, landlordListingStatus, listingNextAction, listingReviewRequirements } from "@/lib/provider/listing-progress";

interface PropertySubmissionProgressProps {
  propertyId: string;
  description: string;
  detailStatus?: PropertyDetailsStatus | null;
  photoCount: number;
  photoPublicationPending?: boolean;
  publicationStatus: string;
  verificationStatus?: string;
  roomTypeCount?: number;
  current?: "details";
  listingAction?: ReactNode;
}

export default function PropertySubmissionProgress({
  propertyId,
  description,
  detailStatus,
  photoCount,
  photoPublicationPending = false,
  publicationStatus,
  verificationStatus,
  roomTypeCount,
  current,
  listingAction,
}: PropertySubmissionProgressProps) {
  const base = `/provider/properties/${encodeURIComponent(propertyId)}`;
  const listing = publicationStatus === "draft" && detailStatus === "approved"
    ? { label: "Awaiting publication", tone: "warning" as const }
    : landlordListingStatus(publicationStatus, verificationStatus, roomTypeCount);
  const details = detailStatus ? detailsReviewMeta[detailStatus] : {
    label: detailStatus === undefined ? "Details status unavailable" : "Details not submitted",
    tone: "neutral" as const,
  };
  const missing = listingReviewRequirements(description, photoCount);
  const next = listingNextAction({
    propertyId, publication: publicationStatus, detailStatus, description, photoCount, photoPublicationPending,
  });
  const waiting = publicationStatus === "pending_review" || detailStatus === "pending_review" || photoPublicationPending;
  const visibleToStudents = publicationStatus === "published" && verificationStatus === "verified" && (roomTypeCount ?? 0) > 0;

  let message = "Send the details and photos for agency review and publication.";
  if (detailStatus === undefined) {
    message = "Property details review status is unavailable. Try again later before submitting the listing.";
  }
  if (detailStatus === "pending_review") message = "De Crown Agency is reviewing the submitted details and photos.";
  if (detailStatus === "changes_requested" || detailStatus === "rejected") message = "Read the agency feedback, then update the property details and send them again.";
  if (detailStatus === "approved") {
    message = "De Crown Agency approved the property details. If the listing is not published, the agency needs to finish publication.";
  }
  if (publicationStatus === "pending_review") {
    message = detailStatus === "approved"
      ? "Property details are approved. The listing is not published yet. De Crown Agency is reviewing it."
      : "De Crown Agency is reviewing the listing for publication.";
  }
  if (publicationStatus === "draft" && detailStatus === "approved" && !photoPublicationPending && (missing.description || missing.photos)) {
    const requirements = [missing.description && "a description of at least 20 characters", missing.photos && "a listing photo"].filter(Boolean);
    message = "Property details are approved. Before the agency can publish, add " + requirements.join(" and ") + ".";
  }
  if (photoPublicationPending) message = "The property details are approved. De Crown Agency is finishing the photo update.";
  if (publicationStatus === "published") {
    message = visibleToStudents
      ? "Students can find this property in search."
      : verificationStatus !== "verified"
        ? "De Crown Agency needs to verify this listing before students can find it."
        : "De Crown Agency needs to add a room type before students can find this listing.";
  }
  if (publicationStatus === "archived") message = "This property is archived.";
  if (publicationStatus === "rejected") message = "Read the listing feedback before sending it back for review.";

  const linkClass = "inline-flex min-h-10 items-center rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white hover:bg-[var(--portal-blue)]";

  return (
    <section id={current ? undefined : "agency-review"} aria-label="Property review progress" className="scroll-mt-6 overflow-hidden rounded-xl border border-[var(--portal-line)] bg-white">
      <dl className="grid divide-y divide-[var(--portal-line)] bg-[var(--portal-paper)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3 sm:px-5">
          <dt className="mb-1 text-xs font-semibold text-[var(--portal-muted)]">Property details</dt>
          <dd><StatusPill label={details.label} tone={details.tone} /></dd>
        </div>
        <div className="px-4 py-3 sm:px-5">
          <dt className="mb-1 text-xs font-semibold text-[var(--portal-muted)]">Public listing</dt>
          <dd><StatusPill label={listing.label} tone={listing.tone} /></dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--portal-line)] px-4 py-4 sm:px-5">
        <p className="max-w-xl text-sm leading-6 text-[var(--portal-muted)]">{message}</p>
        <div className="flex flex-wrap gap-2">
          {next && (!listingAction || next.href !== base + "#agency-review") && !(current === "details" && next.href.startsWith(base + "/details"))
            ? <Link href={next.href} className={linkClass}>{next.label}</Link>
            : null}
          {listingAction}
          {waiting ? <RefreshReviewStatus /> : null}
        </div>
      </div>
    </section>
  );
}
