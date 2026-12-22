import LegacyRecordLink from "@/components/portal/LegacyRecordLink";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import DataWarning from "@/components/portal/DataWarning";
import EmptyState from "@/components/portal/EmptyState";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
import PropertySwitcher from "@/components/portal/PropertySwitcher";
import SectionCard from "@/components/portal/SectionCard";
import StatusPill from "@/components/portal/StatusPill";
import { requireLandlord } from "@/lib/data/landlord-auth";
import {
  buildOccupancyReport,
  buildPaymentReport,
  buildPortfolioMetrics,
  getLandlordWorkspace,
  resolvePropertyScope,
  scopeLandlordWorkspace,
  toPropertyOptions,
} from "@/lib/data/landlord-portal";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { paymentStatusMeta } from "@/lib/portal-status";

export const metadata: Metadata = {
  title: "Reports",
};

interface ReportsPageProps {
  searchParams: Promise<{
    property?: string;
  }>;
}

function downloadHref(type: "payments" | "occupancy", propertyId: string | null) {
  const params = new URLSearchParams({ type });

  if (propertyId) {
    params.set("property", propertyId);
  }

  return `/provider/reports/export?${params.toString()}`;
}

async function ReportsContent({ searchParams }: ReportsPageProps) {
  const [{ provider }, query] = await Promise.all([
    requireLandlord(),
    searchParams,
  ]);

  const workspace = await getLandlordWorkspace(provider.id);
  const scopedProperty = resolvePropertyScope(workspace, query.property);
  const scopedId = scopedProperty?.id ?? null;
  const scoped = scopeLandlordWorkspace(workspace, scopedId);
  const metrics = buildPortfolioMetrics(
    scoped.properties,
    scoped.payments,
    scoped.inspections,
  );
  const paymentRows = buildPaymentReport(scoped, scopedId ?? undefined);
  const occupancyRows = buildOccupancyReport(scoped, scopedId ?? undefined);

  const paymentDates = scoped.payments
    .map((payment) => payment.created_at)
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  const paymentRange =
    paymentDates.length > 0
      ? `${formatDate(paymentDates[0])} – ${formatDate(
          paymentDates[paymentDates.length - 1],
        )}`
      : "No payments recorded";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reports"
        title="Reports"
        description={
          scopedProperty
            ? `Downloadable records for ${scopedProperty.name}, generated live from platform data.`
            : "Downloadable payment and occupancy records for your portfolio, generated live from platform data."
        }
        actions={
          <PropertySwitcher
            properties={toPropertyOptions(workspace.properties)}
            selectedId={scopedId}
            basePath="/provider/reports"
          />
        }
      />

      <DataWarning warnings={workspace.warnings} />

      {metrics.propertyCount === 0 ? (
        <EmptyState
          title="No reports available yet"
          description="Reports become available as De Crown Agency manages your properties. Register a hostel to begin."
          action={
            <Link
              href="/provider/properties/new"
              className="inline-flex rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
            >
              Register a hostel
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <SectionCard
              title="Payment records"
              description="Every accommodation payment recorded for the selected scope."
              action={
                <a
                  href={downloadHref("payments", scopedId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--portal-navy)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--portal-blue)]"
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
                    <path d="M12 3v12" />
                    <path d="m7 10 5 5 5-5" />
                    <path d="M5 21h14" />
                  </svg>
                  Download CSV
                </a>
              }
            >
              <dl className="grid gap-3 text-left min-[560px]:grid-cols-3 min-[560px]:text-center sm:grid-cols-1 sm:text-left xl:grid-cols-3 xl:text-center">
                <div>
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Records
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-navy)]">
                    {formatNumber(paymentRows.length)}
                  </dd>
                </div>
                <div className="xl:border-x border-[var(--portal-line)]">
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Verified
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-green)]">
                    {formatCurrency(metrics.verifiedRevenue)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Pending
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-ink)]">
                    {formatCurrency(metrics.pendingRevenue)}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-[var(--portal-line)] pt-3 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
                Date range: {paymentRange}
              </p>
            </SectionCard>

            <SectionCard
              title="Occupancy report"
              description="Physical room totals, availability and occupancy for the selected scope."
              action={
                <a
                  href={downloadHref("occupancy", scopedId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--portal-navy)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--portal-blue)]"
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
                    <path d="M12 3v12" />
                    <path d="m7 10 5 5 5-5" />
                    <path d="M5 21h14" />
                  </svg>
                  Download CSV
                </a>
              }
            >
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Room types
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-navy)]">
                    {formatNumber(occupancyRows.length)}
                  </dd>
                </div>
                <div className="border-x border-[var(--portal-line)]">
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Total rooms
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-ink)]">
                    {formatNumber(metrics.totalRooms)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                    Available
                  </dt>
                  <dd className="portal-tabular mt-1 text-lg font-semibold text-[var(--portal-green)]">
                    {formatNumber(metrics.availableRooms)}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-[var(--portal-line)] pt-3 text-[0.68rem] leading-5 text-[var(--portal-muted)]">
                Occupancy counts rooms with confirmed allocations. A shared room may also have available places.
              </p>
            </SectionCard>
          </div>

          <LegacyRecordLink base="/provider/reports"/>
          <Link className="landlord-link" href={"/provider/settlements"+(scopedId?"?property="+scopedId:"")}>View settlement statements →</Link>

          <SectionCard
            title="Payment records preview"
            description={`Showing ${Math.min(
              paymentRows.length,
              8,
            )} of ${formatNumber(paymentRows.length)} records.`}
            action={
              <a
                href={downloadHref("payments", scopedId)}
                className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
              >
                Download all
              </a>
            }
            bodyClassName="p-0"
          >
            {paymentRows.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-[var(--portal-muted)]">
                No payments have been recorded for this scope.
              </p>
            ) : (
              <div className="portal-table-wrap" role="region" aria-label="Payment history" tabIndex={0}>
                <table className="landlord-table">
                  <thead>
                    <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      <th scope="col" className="px-5 py-3">
                        Reference
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Property
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Room type
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Amount
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3">
                        Verified
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--portal-line)]">
                    {paymentRows.slice(0, 8).map((row) => {
                      const status = paymentStatusMeta(row.status);

                      return (
                        <tr key={`${row.reference}-${row.createdAt}`}>
                          <td data-label="Reference" className="px-5 py-3.5">
                            <span className="font-mono text-[0.7rem] text-[var(--portal-ink)]">
                              {row.reference}
                            </span>
                            <p className="mt-0.5 text-[0.62rem] text-[var(--portal-muted)]">
                              {row.createdAt}
                            </p>
                          </td>
                          <td data-label="Property" className="px-4 py-3.5 text-[var(--portal-ink)]">
                            {row.property}
                          </td>
                          <td data-label="Room type" className="px-4 py-3.5 text-[var(--portal-muted)]">
                            {row.roomType}
                          </td>
                          <td data-label="Amount" className="portal-tabular px-4 py-3.5 font-semibold text-[var(--portal-ink)]">
                            {formatCurrency(Number(row.amount))}
                          </td>
                          <td data-label="Status" className="px-4 py-3.5">
                            <StatusPill label={status.label} tone={status.tone} />
                          </td>
                          <td data-label="Verified" className="portal-tabular px-5 py-3.5 text-[var(--portal-muted)]">
                            {row.verifiedAt || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Occupancy report preview"
            description={`${formatNumber(
              occupancyRows.length,
            )} room types for the selected scope.`}
            action={
              <a
                href={downloadHref("occupancy", scopedId)}
                className="text-xs font-semibold text-[var(--portal-navy)] underline-offset-4 hover:underline"
              >
                Download all
              </a>
            }
            bodyClassName="p-0"
          >
            {occupancyRows.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-[var(--portal-muted)]">
                No room types have been recorded for this scope.
              </p>
            ) : (
              <div className="portal-table-wrap" role="region" aria-label="Occupancy by room type" tabIndex={0}>
                <table className="landlord-table">
                  <thead>
                    <tr className="border-b border-[var(--portal-line)] bg-[var(--portal-paper)] text-[0.6rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
                      <th scope="col" className="px-5 py-3">
                        Property
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Room type
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Annual rent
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
                    {occupancyRows.map((row) => (
                      <tr
                        key={`${row.property}-${row.roomType}-${row.annualRent}`}
                      >
                        <td data-label="Property" className="px-5 py-3.5 text-[var(--portal-ink)]">
                          {row.property}
                        </td>
                        <td data-label="Room type" className="px-4 py-3.5 font-medium text-[var(--portal-ink)]">
                          {row.roomType}
                        </td>
                        <td data-label="Annual rent" className="portal-tabular px-4 py-3.5 text-[var(--portal-ink)]">
                          {formatCurrency(Number(row.annualRent))}
                        </td>
                        <td data-label="Total" className="portal-tabular px-4 py-3.5 text-[var(--portal-muted)]">
                          {formatNumber(row.totalRooms)}
                        </td>
                        <td data-label="Occupied" className="portal-tabular px-4 py-3.5 text-[var(--portal-muted)]">
                          {formatNumber(row.occupiedRooms)}
                        </td>
                        <td data-label="Available" className="portal-tabular px-4 py-3.5 font-semibold text-[var(--portal-green)]">
                          {formatNumber(row.availableRooms)}
                        </td>
                        <td data-label="Occupancy" className="portal-tabular px-5 py-3.5 text-[var(--portal-ink)]">
                          {row.occupancyRate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <div className="rounded-2xl border border-[var(--portal-line)] bg-white px-5 py-4 text-xs leading-5 text-[var(--portal-muted)]">
            <span className="font-semibold text-[var(--portal-ink)]">
              About these reports.
            </span>{" "}
            Reports are generated live from platform records at the moment you
            download them. They are not payout or settlement statements.
            Automated monthly statements are planned but are not part of this
            release.
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportsPage({ searchParams }: ReportsPageProps) {
  return (
    <Suspense fallback={<PortalLoading />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
