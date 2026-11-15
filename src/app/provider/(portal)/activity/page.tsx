import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  countActivityByKind,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Agency Activities",
};

const KINDS = [
  { value: "all", label: "All" },
  { value: "inspection", label: "Inspections" },
  { value: "payment", label: "Payments" },
  { value: "listing", label: "Listing decisions" },
  { value: "assignment", label: "Agency assignments" },
] as const;

type ActivityFilter = (typeof KINDS)[number]["value"];

interface ActivityPageProps {
  searchParams: Promise<{
    property?: string;
    kind?: string;
  }>;
}

function isActivityFilter(value: string | undefined): value is ActivityFilter {
  return KINDS.some((kind) => kind.value === value);
}

function activityHref(kind: ActivityFilter, propertyId: string | null) {
  const params = new URLSearchParams();

  if (propertyId) {
    params.set("property", propertyId);
  }

  if (kind !== "all") {
    params.set("kind", kind);
  }

  const query = params.toString();
  return `/provider/activity${query ? `?${query}` : ""}`;
}

async function ActivityContent({ searchParams }: ActivityPageProps) {
  const [{ provider }, query] = await Promise.all([
    requireLandlord(),
    searchParams,
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const scopedProperty = resolvePropertyScope(workspace, query.property);
  const scopedId = scopedProperty?.id ?? null;
  const scoped = scopeLandlordWorkspace(workspace, scopedId);
  const events = buildActivityEvents(scoped);
  const counts = countActivityByKind(events);
  const activeKind: ActivityFilter = isActivityFilter(query.kind)
    ? query.kind
    : "all";
  const filtered =
    activeKind === "all"
      ? events
      : events.filter((event) => event.kind === activeKind);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Agency activity"
        title="Agency Activities"
        description={
          scopedProperty
            ? `Everything De Crown has recorded for ${scopedProperty.name}.`
            : "A read-only record of the work De Crown Agency performs on your properties."
        }
        actions={
          <PropertySwitcher
            properties={toPropertyOptions(workspace.properties)}
            selectedId={scopedId}
            basePath="/provider/activity"
          />
        }
      />

      <DataWarning warnings={workspace.warnings} />

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--portal-line)] bg-white p-1.5">
        {KINDS.map((kind) => {
          const active = kind.value === activeKind;
          const count = counts[kind.value];

          return (
            <Link
              key={kind.value}
              href={activityHref(kind.value, scopedId)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[var(--portal-navy)] text-white"
                  : "text-[var(--portal-muted)] hover:bg-[var(--portal-paper)] hover:text-[var(--portal-ink)]"
              }`}
            >
              {kind.label}
              <span
                className={`portal-tabular rounded-full px-1.5 py-0.5 text-[0.6rem] ${
                  active
                    ? "bg-white/15 text-white"
                    : "bg-[var(--portal-paper)] text-[var(--portal-muted)]"
                }`}
              >
                {formatNumber(count)}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <SectionCard
          title="Activity timeline"
          description="Newest first. Derived from inspection updates, verified payments, listing decisions and agency assignments."
        >
          <ActivityFeed
            events={filtered}
            emptyLabel={
              activeKind === "all"
                ? "No agency activity has been recorded yet."
                : "No activity of this type has been recorded yet."
            }
          />
        </SectionCard>

        <div className="space-y-6">
          <SectionCard
            title="Maintenance updates"
            description="Coordinated by De Crown Agency."
          >
            <EmptyState
              compact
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
                  <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4 2.6-2.6Z" />
                </svg>
              }
              title="Maintenance records are not connected yet"
              description="De Crown coordinates maintenance outside the platform today. When maintenance records are available, requests, updates and completion notes will appear here — read-only."
            />
          </SectionCard>

          <SectionCard
            title="What De Crown handles"
            description="Operational responsibilities stay with the agency."
          >
            <ul className="space-y-2.5 text-xs leading-5 text-[var(--portal-muted)]">
              {[
                "Tenant applications and screening",
                "Tenant allocation and tenancy agreements",
                "Rent collection and payment verification",
                "Maintenance coordination",
                "Property inspections",
                "Day-to-day property operations",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--portal-gold)]"
                  />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-[var(--portal-line)] pt-3 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
              Only updates that exist as platform records are shown. The portal
              does not create, approve or modify agency activity.
            </p>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

export default function ActivityPage({ searchParams }: ActivityPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <ActivityContent searchParams={searchParams} />
    </Suspense>
  );
}
