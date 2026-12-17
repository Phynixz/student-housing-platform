import type { LandlordProperty } from "@/lib/data/landlord-portal";
import type { PropertyDetailsStatus } from "@/lib/data/property-details";
import type { PortalStatusMeta } from "@/lib/portal-status";

export const detailsReviewMeta = {
  draft: { label: "Details draft", tone: "neutral" },
  pending_review: { label: "Details in review", tone: "info" },
  changes_requested: { label: "Details need changes", tone: "warning" },
  approved: { label: "Details approved", tone: "positive" },
  rejected: { label: "Details rejected", tone: "danger" },
} satisfies Record<PropertyDetailsStatus, PortalStatusMeta>;

export function listingReviewRequirements(description: string, photoCount: number) {
  return {
    description: description.trim().length < 20,
    photos: photoCount === 0,
  };
}

export function listingReviewBlocker(description: string, photoCount: number) {
  const missing = listingReviewRequirements(description, photoCount);
  if (missing.description) return "description";
  if (missing.photos) return "photos";
  return null;
}

export function listingSubmissionBlocker({
  detailsAvailable,
  detailStatus,
  photoPublicationPending,
}: {
  detailsAvailable: boolean;
  detailStatus: PropertyDetailsStatus | null | undefined;
  photoPublicationPending: boolean;
}) {
  if (!detailsAvailable) {
    return "Property details review status is unavailable. Try again later.";
  }
  if (detailStatus && detailStatus !== "approved") {
    return "Wait for De Crown Agency to approve the property details before submitting the listing.";
  }
  if (photoPublicationPending) {
    return "Wait for De Crown Agency to finish publishing the approved property photos before submitting the listing.";
  }
  return null;
}

export function landlordListingStatus(publication: string, verification?: string, roomTypeCount?: number): PortalStatusMeta {
  switch (publication) {
    case "draft": return { label: "Listing not submitted", tone: "neutral" };
    case "pending_review": return { label: "Listing awaiting approval", tone: "warning" };
    case "rejected": return { label: "Listing returned", tone: "danger" };
    case "published":
      if (verification !== "verified") return { label: "Published, verification pending", tone: "warning" };
      if (roomTypeCount === 0) return { label: "Published, room type needed", tone: "warning" };
      return { label: "Published", tone: "positive" };
    default: return { label: "Archived", tone: "neutral" };
  }
}

export function listingNextAction({ propertyId, publication, detailStatus, description, photoCount, photoPublicationPending = false }: {
  propertyId: string;
  publication: string;
  detailStatus: PropertyDetailsStatus | null | undefined;
  description: string;
  photoCount: number;
  photoPublicationPending?: boolean;
}) {
  const base = "/provider/properties/" + encodeURIComponent(propertyId);
  if (publication === "archived") return null;
  if (publication === "rejected") return { label: "Review listing feedback", href: base + "#listing-feedback", priority: 0 };
  if (detailStatus === "changes_requested" || detailStatus === "rejected") {
    return { label: "Review details feedback", href: base + "/details", priority: 0 };
  }
  if (publication === "draft") {
    if (detailStatus === "draft") return { label: "Continue registration", href: base + "/details", priority: 1 };
    const blocker = listingReviewBlocker(description, photoCount);
    if (blocker === "description") return { label: "Add a listing description", href: base + "/edit", priority: 1 };
    if (blocker === "photos") {
      if (photoPublicationPending || detailStatus === "pending_review" || detailStatus === undefined) return null;
      return { label: "Add property photos", href: base + (detailStatus === null ? "/images" : "/details#property-photos"), priority: 1 };
    }
    if (detailStatus === "approved") return null;
    if (detailStatus === undefined || detailStatus === "pending_review" || photoPublicationPending) return null;
    return { label: "Submit listing for review", href: base + "#agency-review", priority: 1 };
  }
  if (detailStatus === undefined || detailStatus === "pending_review") return null;
  if (detailStatus === "draft" || detailStatus === null) {
    return { label: "Complete property details", href: base + "/details", priority: 2 };
  }
  return null;
}

export function getPropertyNextAction(property: LandlordProperty, detailStatus: PropertyDetailsStatus | null | undefined, photoPublicationPending = false) {
  return listingNextAction({
    propertyId: property.id, publication: property.publication_status, description: property.description,
    photoCount: property.property_images.length, detailStatus, photoPublicationPending,
  });
}
