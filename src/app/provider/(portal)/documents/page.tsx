import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import SectionCard from "@/components/portal/SectionCard";
import { requireLandlord } from "@/lib/data/landlord-auth";

export const metadata: Metadata = {
  title: "Documents",
};

const DOCUMENT_TYPES = [
  {
    title: "Tenancy agreements",
    description:
      "Signed agreements between De Crown and each tenant, once they are connected to the portal.",
  },
  {
    title: "Inspection reports",
    description:
      "Condition and inspection notes recorded during property checks.",
  },
  {
    title: "Monthly statements",
    description:
      "Period summaries of verified payments and occupancy for your records.",
  },
  {
    title: "Receipts and confirmations",
    description:
      "Payment confirmations and other documents issued by the agency.",
  },
];

async function DocumentsContent() {
  await requireLandlord();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Documents"
        title="Documents"
        description="Authorized property documents shared with you by De Crown Agency. This area is read-only."
      />

      <EmptyState
        icon={
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
            <path d="M14 3v5h5" />
            <path d="M9 13h6M9 17h4" />
          </svg>
        }
        title="No documents are available yet"
        description="De Crown keeps tenancy agreements, inspection reports, statements and receipts with the agency. No documents have been connected to this portal yet, so there is nothing to show or download here."
        footnote="Documents will appear here only after the agency publishes them to your account. The portal cannot upload, edit or delete them."
      />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard
          title="What will appear here"
          description="Document types the portal is designed to support."
        >
          <ul className="grid gap-3 sm:grid-cols-2">
            {DOCUMENT_TYPES.map((type) => (
              <li
                key={type.title}
                className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] p-4"
              >
                <p className="text-sm font-semibold text-[var(--portal-ink)]">
                  {type.title}
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                  {type.description}
                </p>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard
          title="Available now"
          description="Records you can review today."
        >
          <ul className="space-y-3">
            <li className="flex items-start justify-between gap-3 rounded-xl border border-[var(--portal-line)] p-4">
              <div>
                <p className="text-sm font-semibold text-[var(--portal-ink)]">
                  Property details and photos
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                  Listing information for every property in your portfolio.
                </p>
              </div>
              <Link
                href="/provider/properties"
                className="shrink-0 text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
              >
                Open
              </Link>
            </li>
            <li className="flex items-start justify-between gap-3 rounded-xl border border-[var(--portal-line)] p-4">
              <div>
                <p className="text-sm font-semibold text-[var(--portal-ink)]">
                  Payment and occupancy records
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                  Downloadable CSV reports generated from platform records.
                </p>
              </div>
              <Link
                href="/provider/reports"
                className="shrink-0 text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
              >
                Open
              </Link>
            </li>
            <li className="flex items-start justify-between gap-3 rounded-xl border border-[var(--portal-line)] p-4">
              <div>
                <p className="text-sm font-semibold text-[var(--portal-ink)]">
                  Agency activity
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
                  Inspections, payments and listing decisions recorded for you.
                </p>
              </div>
              <Link
                href="/provider/activity"
                className="shrink-0 text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
              >
                Open
              </Link>
            </li>
          </ul>
        </SectionCard>
      </div>

      <div className="rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-sand)]/70 px-5 py-4 text-xs leading-5 text-[var(--portal-muted)]">
        <span className="font-semibold text-[var(--portal-ink)]">
          Need a document now?
        </span>{" "}
        Contact De Crown Agency through{" "}
        <Link
          href="/support"
          className="font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
        >
          support
        </Link>{" "}
        and the team can share authorized copies with you.
      </div>
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<PortalLoading />}>
      <DocumentsContent />
    </Suspense>
  );
}
