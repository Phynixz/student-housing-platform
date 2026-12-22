import OccupancyBar from "@/components/portal/OccupancyBar";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";

import ActivityFeed from "@/components/portal/ActivityFeed";
import DataWarning from "@/components/portal/DataWarning";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";

import StatusPill from "@/components/portal/StatusPill";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildActivityEvents,
  buildPortfolioMetrics,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { getLatestPropertyDetailsStatuses } from "@/lib/data/property-details";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { isPubliclyLive, publicationStatusMeta } from "@/lib/portal-status";
import { propertyImagePublicUrl } from "@/lib/property-images";
import { getPropertyNextAction } from "@/lib/provider/listing-progress";

export const metadata: Metadata = {
  title: "Dashboard",
};

interface DashboardPageProps {
  searchParams: Promise<{
    property?: string;
  }>;
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const [{ provider }, query] = await Promise.all([
    requireLandlord(),
    searchParams,
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const scopedProperty = resolvePropertyScope(workspace, query.property);
  const scopedId = scopedProperty?.id ?? null;
  const scoped = scopeLandlordWorkspace(workspace, scopedId);
  const detailStatusesResult = await getLatestPropertyDetailsStatuses(
    scoped.properties.map((property) => property.id),
    provider.id,
  );
  const latestDetailsByProperty = new Map(
    detailStatusesResult.status === "available"
      ? detailStatusesResult.submissions.map((submission) => [
          submission.property_id,
          submission,
        ])
      : [],
  );
  const metrics = buildPortfolioMetrics(
    scoped.properties,
    scoped.payments,
    scoped.inspections,
  );
  const activity = buildActivityEvents(scoped).slice(0, 5);
  const nextActions = scoped.properties.flatMap((property) => {
    const details = latestDetailsByProperty.get(property.id);
    const action = getPropertyNextAction(
      property,
      detailStatusesResult.status === "available" ? details?.status ?? null : undefined,
      details?.status === "approved" && Boolean(details.photo_paths?.length) && !details.photos_published_at,
    );
    return action ? [{ property, action }] : [];
  }).sort((a, b) => a.action.priority - b.action.priority);
  const paymentsAvailable = !workspace.warnings.some(key => key === "payments" || key === "room collections");
  const inspectionsAvailable = !workspace.warnings.includes("inspections");
  const publishedCount = scoped.properties.filter((property) => isPubliclyLive(property) && property.room_types.length > 0).length;
  const activityHref = scopedId
    ? `/provider/activity?property=${encodeURIComponent(scopedId)}`
    : "/provider/activity";
  const propertiesHref = scopedId
    ? `/provider/properties/${scopedId}`
    : "/provider/properties";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={provider.display_name?.trim() || "Landlord portal"}
        title="Portfolio overview"
        description={
          scopedProperty
            ? `Showing agency reviews and records for ${scopedProperty.name}.`
            : "Check occupancy, follow agency reviews and open a property to see its rooms."
        }
        actions={
          workspace.properties.length > 0 ? (
            <>
              {workspace.properties.length > 1 ? (
                <PropertySwitcher
                  properties={toPropertyOptions(workspace.properties)}
                  selectedId={scopedId}
                  basePath="/provider"
                />
              ) : null}
              <Link
                href="/provider/properties/new"
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
              >
                Register a hostel
              </Link>
            </>
          ) : null
        }
      />

      <DataWarning warnings={workspace.warnings} />
      {detailStatusesResult.status === "unavailable" ? (
        <p
          role="status"
          className="rounded-xl border-l-4 border-[var(--portal-amber)] bg-[var(--portal-amber-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-amber)]"
        >
          Details review status is temporarily unavailable.
        </p>
      ) : null}

      {!metrics.propertyCount ? (
        <section className="landlord-opening">
          <div><h2>Register your first hostel</h2>
          <p>Save a draft, add rooms and photos, then submit it to De Crown Agency.</p></div>
          <Link className="landlord-button" href="/provider/properties/new">Register a hostel →</Link>
        </section>
      ) : <>
        <div className="landlord-metrics">
          <Link href={propertiesHref}><span>Public listings</span><strong>{publishedCount} of {metrics.propertyCount}</strong></Link>
          <Link href={scopedId?propertiesHref+"/rooms":"/provider/occupants"}><span>Rooms occupied</span><strong>{formatNumber(metrics.occupiedRooms)} of {formatNumber(metrics.totalRooms)}</strong></Link>
          <Link href={"/provider/performance"+(scopedId?"?property="+scopedId:"")}><span>Verified revenue</span><strong>{paymentsAvailable ? formatCurrency(metrics.verifiedRevenue) : "Unavailable"}</strong></Link>
          <Link href={activityHref}><span>Open inspections</span><strong>{inspectionsAvailable ? formatNumber(metrics.openInspections) : "Unavailable"}</strong></Link>
        </div>
        <SectionCard title="Properties & rooms"
          action={<Link className="landlord-link" href={propertiesHref}>{scopedId?"Open property":"All properties"} →</Link>}
          bodyClassName="p-0">
          <ul className="divide-y divide-[var(--portal-line)]">
            {metrics.perProperty.slice(0,6).map(({property,metrics:item})=>{
              const cover = property.property_images[0];
              const href = "/provider/properties/"+property.id;
              return <li key={property.id} className="landlord-property">
                <Link href={href}>
                  <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-md bg-[var(--portal-sand)] font-serif text-xl">
                    {cover?<Image src={propertyImagePublicUrl(cover.storage_path)} alt="" sizes="56px" fill unoptimized className="object-cover"/>:property.name.charAt(0)}
                  </span>
                  <span><strong>{property.name}</strong><small>{property.area}</small></span>
                </Link>
                <StatusPill {...publicationStatusMeta(property.publication_status)}/>
                <div>
                  {item.totalRooms?<OccupancyBar value={item.occupancyRate} detail={item.occupiedRooms+" of "+item.totalRooms+" occupied · "+formatPercent(item.occupancyRate)} size="sm"/>:<span>No registered rooms</span>}
                </div>
                <Link className="landlord-link" href={href+"/rooms"}>View rooms →</Link>
              </li>;
            })}
          </ul>
        </SectionCard>
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <SectionCard title="Listing tasks" action={<Link className="landlord-link" href="/provider/submissions">Submissions →</Link>}>
            {nextActions.length ? <ul className="divide-y divide-[var(--portal-line)]">
              {nextActions.slice(0,5).map(({property,action})=>(
                <li key={property.id}>
                  <Link className="flex items-center justify-between gap-3 py-3 text-sm" href={action.href}>
                    <strong>{property.name}</strong>
                    <span className="text-right text-[var(--portal-muted)]">{action.label} →</span>
                  </Link>
                </li>
              ))}
            </ul>:<p className="text-sm text-[var(--portal-muted)]">{detailStatusesResult.status==="available"?"No listing tasks need your attention.":"Listing tasks are temporarily unavailable."}</p>}
          </SectionCard>
          <SectionCard title="Recent activity" action={<Link className="landlord-link" href={activityHref}>Activity →</Link>}>
            <ActivityFeed events={activity} showProperty={!scopedId} emptyLabel="No recent agency activity."/>
          </SectionCard>
        </div>
      </>}
    </div>
  );
}

export default function DashboardPage({ searchParams }: DashboardPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
