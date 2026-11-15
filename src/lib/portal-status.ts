export type PortalTone =
  | "neutral"
  | "positive"
  | "warning"
  | "danger"
  | "info";

export interface PortalStatusMeta {
  label: string;
  tone: PortalTone;
}

function humanize(value: string) {
  const words = value.replaceAll("_", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const PUBLICATION_STATUS: Record<string, PortalStatusMeta> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_review: { label: "In review", tone: "warning" },
  published: { label: "Published", tone: "positive" },
  rejected: { label: "Needs changes", tone: "danger" },
  archived: { label: "Archived", tone: "neutral" },
};

const VERIFICATION_STATUS: Record<string, PortalStatusMeta> = {
  unverified: { label: "Unverified", tone: "neutral" },
  pending: { label: "Verification pending", tone: "warning" },
  verified: { label: "Verified", tone: "positive" },
  rejected: { label: "Verification failed", tone: "danger" },
};

const PAYMENT_STATUS: Record<string, PortalStatusMeta> = {
  paid: { label: "Verified", tone: "positive" },
  initialized: { label: "Pending", tone: "warning" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  abandoned: { label: "Abandoned", tone: "danger" },
  reversed: { label: "Reversed", tone: "neutral" },
  refunded: { label: "Refunded", tone: "neutral" },
};

const INSPECTION_STATUS: Record<string, PortalStatusMeta> = {
  requested: { label: "New request", tone: "info" },
  confirmed: { label: "Confirmed", tone: "positive" },
  completed: { label: "Completed", tone: "positive" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  declined: { label: "Declined", tone: "danger" },
};

const PROVIDER_TYPE: Record<string, string> = {
  landlord: "Landlord",
  agent: "Agent",
  property_manager: "Property manager",
};

export function publicationStatusMeta(status: string): PortalStatusMeta {
  return (
    PUBLICATION_STATUS[status] ?? { label: humanize(status), tone: "neutral" }
  );
}

export function verificationStatusMeta(status: string): PortalStatusMeta {
  return (
    VERIFICATION_STATUS[status] ?? {
      label: humanize(status),
      tone: "neutral",
    }
  );
}

export function paymentStatusMeta(status: string): PortalStatusMeta {
  return (
    PAYMENT_STATUS[status] ?? { label: humanize(status), tone: "neutral" }
  );
}

export function inspectionStatusMeta(status: string): PortalStatusMeta {
  return (
    INSPECTION_STATUS[status] ?? { label: humanize(status), tone: "neutral" }
  );
}

export function providerTypeLabel(type: string) {
  return PROVIDER_TYPE[type] ?? humanize(type);
}

export function isPubliclyLive(property: {
  publication_status: string;
  verification_status: string;
}) {
  return (
    property.publication_status === "published" &&
    property.verification_status === "verified"
  );
}
