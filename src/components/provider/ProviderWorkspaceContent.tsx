import Link from "next/link";
import { redirect } from "next/navigation";

import { signOut } from "@/app/auth/actions";
import {
  assignAgentToProperty,
  removeAgentFromProperty,
} from "@/app/provider/agents/actions";
import { updateInspectionStatus } from "@/app/provider/inspections/actions";
import { submitPropertyForReview } from "@/app/provider/properties/actions";
import { updateRoomAvailability } from "@/app/provider/rooms/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import { getAvailabilityFreshness } from "@/lib/availability";
import {
  getAssignedAgentProperties,
  getVerifiedAgents,
  getVisibleAgentAssignments,
} from "@/lib/data/provider-agents";
import {
  getProviderInspectionRequests,
  type ProviderInspectionStatus,
} from "@/lib/data/provider-inspections";
import {
  getProviderPayments,
  type ProviderAccommodationPayment,
} from "@/lib/data/accommodation-payments";
import {
  getProviderProperties,
  type ProviderProperty,
} from "@/lib/data/provider-properties";
import { getCurrentProvider } from "@/lib/data/providers";

interface ProviderWorkspaceContentProps {
  searchParams: Promise<{
    message?: string;
    inspection?: string;
  }>;
}

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

const inspectionFilters = [
  { value: "all", label: "All" },
  { value: "requested", label: "New" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "closed", label: "Closed" },
] as const;

type InspectionFilter = (typeof inspectionFilters)[number]["value"];

function statusLabel(value: string) {
  return value.replaceAll("_", " ");
}

function statusMessage(value: string) {
  if (value === "pending_review") {
    return "Awaiting admin review";
  }

  if (value === "published") {
    return "Published — visible in the marketplace";
  }

  if (value === "rejected") {
    return "Changes required before resubmission";
  }

  if (value === "draft") {
    return "Draft — not submitted yet";
  }

  return statusLabel(value);
}

function peopleLabel(value: "1" | "2" | "3" | "4+") {
  if (value === "4+") {
    return "4+ people";
  }

  return `${value} ${value === "1" ? "person" : "people"}`;
}

function matchesInspectionFilter(
  status: ProviderInspectionStatus,
  filter: InspectionFilter,
) {
  if (filter === "all") {
    return true;
  }

  if (filter === "closed") {
    return status === "cancelled" || status === "declined";
  }

  return status === filter;
}

function listingReadiness(property: ProviderProperty) {
  const rooms = property.room_types;
  const checks = [
    {
      label: "Description written",
      done: property.description.trim().length >= 20,
    },
    { label: "At least one room type", done: rooms.length > 0 },
    {
      label: "Rent and capacity set",
      done:
        rooms.length > 0 &&
        rooms.every((room) => Number(room.annual_rent) > 0 && room.capacity >= 1),
    },
    {
      label: "Availability counts accurate",
      done:
        rooms.length > 0 &&
        rooms.every(
          (room) =>
            room.total_count >= 1 &&
            room.available_count >= 0 &&
            room.available_count <= room.total_count,
        ),
    },
    {
      label: "At least one property photo",
      done: property.property_images.length > 0,
    },
    {
      label: "Fees listed for every room type",
      done: rooms.length > 0 && rooms.every((room) => room.property_fees.length > 0),
    },
  ];
  const completed = checks.filter((check) => check.done).length;

  return {
    checks,
    completed,
    total: checks.length,
    ready: completed === checks.length,
  };
}

function propertyRoomTotals(property: ProviderProperty) {
  const total = property.room_types.reduce(
    (sum, room) => sum + room.total_count,
    0,
  );
  const available = property.room_types.reduce(
    (sum, room) => sum + room.available_count,
    0,
  );

  return { total, available, occupied: Math.max(0, total - available) };
}

export default async function ProviderWorkspaceContent({
  searchParams,
}: ProviderWorkspaceContentProps) {
  const [{ user, provider }, params] = await Promise.all([
    getCurrentProvider(),
    searchParams,
  ]);

  if (!user) {
    redirect("/login?next=/list-property");
  }

  if (!provider) {
    redirect("/provider/onboarding");
  }

  const isAgent = provider.provider_type === "agent";

  const [properties, inspectionRequests, verifiedAgents, assignments, payments] =
    await Promise.all([
      isAgent
        ? getAssignedAgentProperties(provider.id)
        : getProviderProperties(provider.id),
      getProviderInspectionRequests(),
      isAgent ? Promise.resolve([]) : getVerifiedAgents(),
      getVisibleAgentAssignments(),
      isAgent
        ? Promise.resolve([] as ProviderAccommodationPayment[])
        : getProviderPayments().catch(
            () => [] as ProviderAccommodationPayment[],
          ),
    ]);

  const assignmentsByProperty = new Map(
    assignments.map((assignment) => [assignment.property_id, assignment]),
  );

  const requestedCount = inspectionRequests.filter(
    (request) => request.status === "requested",
  ).length;
  const confirmedCount = inspectionRequests.filter(
    (request) => request.status === "confirmed",
  ).length;
  const completedCount = inspectionRequests.filter(
    (request) => request.status === "completed",
  ).length;
  const activeInspectionCount = requestedCount + confirmedCount;

  const attentionCount = isAgent
    ? requestedCount
    : properties.filter(
        (property) =>
          property.publication_status === "draft" ||
          property.publication_status === "rejected",
      ).length;
  const publishedCount = properties.filter(
    (property) => property.publication_status === "published",
  ).length;

  const portfolio = properties.reduce(
    (totals, property) => {
      const rooms = propertyRoomTotals(property);

      return {
        total: totals.total + rooms.total,
        available: totals.available + rooms.available,
        occupied: totals.occupied + rooms.occupied,
        roomTypes: totals.roomTypes + property.room_types.length,
      };
    },
    { total: 0, available: 0, occupied: 0, roomTypes: 0 },
  );
  const occupancyRate =
    portfolio.total > 0
      ? Math.round((portfolio.occupied / portfolio.total) * 100)
      : 0;

  const inspectionFilter: InspectionFilter = inspectionFilters.some(
    (filter) => filter.value === params.inspection,
  )
    ? (params.inspection as InspectionFilter)
    : "all";
  const visibleRequests = inspectionRequests.filter((request) =>
    matchesInspectionFilter(request.status, inspectionFilter),
  );

  const portfolioStats = [
    {
      label: "Room types",
      value: portfolio.roomTypes,
      detail: "Across your listings",
    },
    {
      label: "Total rooms",
      value: portfolio.total,
      detail: "Capacity you manage",
    },
    {
      label: "Available now",
      value: portfolio.available,
      detail: "Ready to rent",
    },
    {
      label: "Occupancy",
      value: `${occupancyRate}%`,
      detail: `${portfolio.occupied} rooms occupied`,
    },
  ];

  const paidProviderPayments = payments.filter(
    (payment) => payment.status === "paid",
  );
  const pendingPayments = payments.filter(
    (payment) => payment.status === "pending",
  );
  const verifiedEarnings = paidProviderPayments.reduce(
    (total, payment) => total + payment.amount_kobo / 100,
    0,
  );

  return (
    <div className="mx-auto max-w-6xl px-5 py-14 lg:px-8 lg:py-20">
      {params.message ? (
        <div
          role="status"
          className="ui-enter mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {params.message}
        </div>
      ) : null}

      <div className="ui-enter flex flex-col gap-6 rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm shadow-[var(--forest)]/5 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
            {isAgent ? "Agent workspace" : "Provider workspace"}
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--forest)]">
            {provider.display_name ?? (isAgent ? "Your agent workspace" : "Your property workspace")}
          </h1>
          <p className="mt-4 max-w-2xl leading-7 text-[var(--muted)]">
            {isAgent
              ? "Manage only the properties owners have assigned to you. Handle student inspection requests and keep every room type's availability accurate without taking ownership of the listing."
              : "Manage your properties, every room type, rents and fees, assign a verified platform agent when you need help with day-to-day student enquiries, and keep availability current."}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              {isAgent ? "Agent verification" : "Provider verification"}
            </p>
            <p className="mt-1 font-bold capitalize text-[var(--forest)]">
              {provider.verification_status}
            </p>
          </div>

          {!isAgent ? (
            <Link
              href="/provider/properties/new"
              className="rounded-xl bg-[var(--forest)] px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-[var(--emerald)]"
            >
              + Add property
            </Link>
          ) : null}

          {!isAgent ? (
            <Link
              href="/provider/settings"
              className="rounded-xl border border-[var(--border)] px-5 py-3 text-center text-sm font-semibold text-[var(--forest)]"
            >
              Account settings
            </Link>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Active inspections",
            value: activeInspectionCount,
            detail: `${requestedCount} new · ${confirmedCount} confirmed`,
            href: "#requests",
          },
          {
            label: isAgent ? "Assigned properties" : "Your properties",
            value: properties.length,
            detail: isAgent ? "Listings you manage" : "Listings in your workspace",
            href: "#properties",
          },
          {
            label: isAgent ? "New requests" : "Needs your attention",
            value: attentionCount,
            detail: isAgent
              ? "Waiting for a response"
              : "Drafts or requested changes",
            href: isAgent ? "#requests" : "#properties",
          },
          {
            label: "Published",
            value: publishedCount,
            detail: `${completedCount} completed inspections`,
            href: "#properties",
          },
        ].map((stat, index) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="ui-enter rounded-2xl border border-[var(--border)] bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--emerald)] hover:shadow-lg hover:shadow-[var(--forest)]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
            style={{ animationDelay: `${(index + 1) * 55}ms` }}
          >
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              {stat.label}
            </span>
            <span className="mt-2 block text-3xl font-bold tabular-nums text-[var(--forest)]">
              {stat.value}
            </span>
            <span className="mt-1 block text-xs text-[var(--muted)]">
              {stat.detail}
            </span>
          </Link>
        ))}
      </div>

      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
              Portfolio snapshot
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[var(--forest)]">
              Every room type at a glance
            </h2>
          </div>
          <p className="text-sm text-[var(--muted)]">
            {portfolio.available} of {portfolio.total} rooms available
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {portfolioStats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-[var(--cream)] px-5 py-4"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                {stat.label}
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--forest)]">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">{stat.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {!isAgent ? (
        <section className="mt-6 rounded-3xl border border-[var(--border)] bg-white p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
                Payments and payouts
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[var(--forest)]">
                Verified accommodation payments
              </h2>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {pendingPayments.length} pending · {paidProviderPayments.length}{" "}
              verified
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Verified earnings
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--forest)]">
                {currencyFormatter.format(verifiedEarnings)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Settled to your Paystack subaccount
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Paid rooms
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--forest)]">
                {paidProviderPayments.length}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Availability is reduced on verification
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--cream)] px-5 py-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Awaiting payment
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--forest)]">
                {pendingPayments.length}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Checkout started but not completed
              </p>
            </div>
          </div>

          {payments.length === 0 ? (
            <p className="mt-5 rounded-2xl bg-[var(--cream)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
              No accommodation payments yet. Students can pay after an
              inspection is completed and your Paystack subaccount is active.
            </p>
          ) : (
            <div className="mt-5 divide-y divide-[var(--border)]">
              {payments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0"
                >
                  <div>
                    <p className="font-semibold text-[var(--forest)]">
                      {payment.properties?.name ?? "Property payment"}
                      {payment.room_types?.name
                        ? ` · ${payment.room_types.name}`
                        : ""}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {payment.reference} ·{" "}
                      {payment.paid_at
                        ? new Date(payment.paid_at).toLocaleDateString("en-NG")
                        : new Date(payment.created_at).toLocaleDateString("en-NG")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[var(--forest)]">
                      {currencyFormatter.format(payment.amount_kobo / 100)}
                    </p>
                    <p className="mt-1 text-xs font-semibold capitalize text-[var(--muted)]">
                      {statusLabel(payment.status)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section id="requests" className="mt-10 scroll-mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
              Student enquiries
            </p>
            <h2 className="mt-2 text-3xl font-bold text-[var(--forest)]">
              Inspection requests
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              {isAgent
                ? "You can only see student requests for properties currently assigned to you."
                : "You can see student requests for your properties even when a registered agent is helping you manage them."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {inspectionFilters.map((filter) => {
              const count =
                filter.value === "all"
                  ? inspectionRequests.length
                  : inspectionRequests.filter((request) =>
                      matchesInspectionFilter(request.status, filter.value),
                    ).length;
              const isActive = filter.value === inspectionFilter;

              return (
                <Link
                  key={filter.value}
                  href={
                    filter.value === "all"
                      ? "/list-property#requests"
                      : `/list-property?inspection=${filter.value}#requests`
                  }
                  aria-current={isActive ? "page" : undefined}
                  className={[
                    "rounded-full px-4 py-2 text-xs font-bold transition",
                    isActive
                      ? "bg-[var(--forest)] text-white"
                      : "border border-[var(--border)] bg-white text-[var(--forest)] hover:border-[var(--emerald)]",
                  ].join(" ")}
                >
                  {filter.label} ({count})
                </Link>
              );
            })}
          </div>
        </div>

        {visibleRequests.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-10 text-center">
            <h3 className="text-xl font-bold text-[var(--forest)]">
              {inspectionRequests.length === 0
                ? "No inspection requests yet."
                : "No requests match this filter."}
            </h3>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
              {inspectionRequests.length === 0
                ? "When a student requests an inspection for a property you can manage, the request will appear here automatically."
                : "Choose another status filter to see the rest of your inspection requests."}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4">
            {visibleRequests.map((request) => (
              <article
                key={request.id}
                className="ui-enter rounded-3xl border border-[var(--border)] bg-white p-6 transition-shadow hover:shadow-lg hover:shadow-[var(--forest)]/5"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
                        {statusLabel(request.status)}
                      </span>
                      {request.room_types?.name ? (
                        <span className="rounded-full bg-[var(--gold)]/25 px-3 py-1 text-xs font-bold text-[var(--ink)]">
                          {request.room_types.name}
                        </span>
                      ) : null}
                      <span className="text-xs text-[var(--muted)]">
                        Requested {new Date(request.created_at).toLocaleDateString("en-NG")}
                      </span>
                    </div>

                    <h3 className="mt-3 text-xl font-bold text-[var(--forest)]">
                      {request.properties?.name ?? "Property inspection"}
                    </h3>

                    <div className="mt-3 grid gap-2 text-sm text-[var(--muted)] sm:grid-cols-2">
                      <p>
                        <span className="font-semibold text-[var(--forest)]">
                          Preferred date:
                        </span>{" "}
                        {new Date(request.preferred_date).toLocaleDateString("en-NG")}
                      </p>
                      <p>
                        <span className="font-semibold text-[var(--forest)]">
                          Planning to stay:
                        </span>{" "}
                        {peopleLabel(request.occupant_group_size)}
                      </p>
                      <p>
                        <span className="font-semibold text-[var(--forest)]">
                          Student phone:
                        </span>{" "}
                        <a
                          href={`tel:${request.contact_phone}`}
                          className="underline underline-offset-4"
                        >
                          {request.contact_phone}
                        </a>
                      </p>
                    </div>

                    {request.note ? (
                      <p className="mt-3 max-w-2xl rounded-2xl bg-[var(--cream)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
                        {request.note}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {request.properties ? (
                      <Link
                        href={`/properties/${request.properties.slug}`}
                        className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)]"
                      >
                        View property
                      </Link>
                    ) : null}

                    {request.status === "requested" ? (
                      <>
                        <form action={updateInspectionStatus}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="status" value="confirmed" />
                          <ActionSubmitButton
                            pendingText="Confirming…"
                            className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--emerald)]"
                          >
                            Confirm
                          </ActionSubmitButton>
                        </form>
                        <form action={updateInspectionStatus}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="status" value="declined" />
                          <ActionSubmitButton
                            pendingText="Declining…"
                            className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700"
                          >
                            Decline
                          </ActionSubmitButton>
                        </form>
                      </>
                    ) : request.status === "confirmed" ? (
                      <>
                        <form action={updateInspectionStatus}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="status" value="completed" />
                          <ActionSubmitButton
                            pendingText="Updating…"
                            className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--emerald)]"
                          >
                            Mark completed
                          </ActionSubmitButton>
                        </form>
                        <form action={updateInspectionStatus}>
                          <input type="hidden" name="requestId" value={request.id} />
                          <input type="hidden" name="status" value="declined" />
                          <ActionSubmitButton
                            pendingText="Declining…"
                            className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700"
                          >
                            Decline
                          </ActionSubmitButton>
                        </form>
                      </>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="properties" className="mt-10 scroll-mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
              {isAgent ? "Assigned accommodation" : "Your properties"}
            </p>
            <h2 className="mt-2 text-3xl font-bold text-[var(--forest)]">
              {isAgent ? "Properties you manage" : "Properties and management"}
            </h2>
          </div>

          {!isAgent ? (
            <Link
              href="/provider/properties/new"
              className="text-sm font-bold text-[var(--forest)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
            >
              Add another property
            </Link>
          ) : null}
        </div>

        {properties.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-[var(--border)] bg-white px-6 py-12 text-center">
            <h3 className="text-xl font-bold text-[var(--forest)]">
              {isAgent ? "No properties assigned yet." : "No property drafts yet."}
            </h3>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
              {isAgent
                ? "A landlord or property owner must assign a property to your verified agent account before you can manage its student enquiries."
                : "Create your first listing with every room type, rent, mandatory fee, availability count, and amenity."}
            </p>
            {!isAgent ? (
              <Link
                href="/provider/properties/new"
                className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
              >
                Create first property
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="mt-6 grid gap-5">
            {properties.map((property) => {
              const canSubmit =
                !isAgent &&
                (property.publication_status === "draft" ||
                  property.publication_status === "rejected");
              const canEditDetails =
                !isAgent &&
                ["draft", "rejected", "published"].includes(
                  property.publication_status,
                );
              const totals = propertyRoomTotals(property);
              const readiness = listingReadiness(property);
              const assignment = assignmentsByProperty.get(property.id);

              return (
                <article
                  key={property.id}
                  className="ui-enter rounded-3xl border border-[var(--border)] bg-white p-6 transition-shadow hover:shadow-lg hover:shadow-[var(--forest)]/5"
                >
                  <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
                          {statusLabel(property.publication_status)}
                        </span>
                        <span className="rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold capitalize text-[var(--muted)]">
                          {statusLabel(property.verification_status)}
                        </span>
                        <span className="rounded-full bg-[var(--gold)]/20 px-3 py-1 text-xs font-bold text-[var(--ink)]">
                          {property.room_types.length}{" "}
                          {property.room_types.length === 1
                            ? "room type"
                            : "room types"}
                        </span>
                      </div>

                      <h3 className="mt-3 text-2xl font-bold text-[var(--forest)]">
                        {property.name}
                      </h3>
                      <div className="mt-2">
                        <p className="text-sm font-medium text-[var(--muted)]">
                          {property.area}
                          {property.universities?.name
                            ? ` · ${property.universities.name}`
                            : ""}
                        </p>
                        {property.distance_label ? (
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            {property.distance_label}
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-4 flex flex-wrap gap-4 text-sm">
                        <span className="text-[var(--muted)]">
                          <span className="font-bold text-[var(--forest)]">
                            {totals.total}
                          </span>{" "}
                          total rooms
                        </span>
                        <span className="text-[var(--muted)]">
                          <span className="font-bold text-[var(--forest)]">
                            {totals.available}
                          </span>{" "}
                          available
                        </span>
                        <span className="text-[var(--muted)]">
                          <span className="font-bold text-[var(--forest)]">
                            {totals.occupied}
                          </span>{" "}
                          occupied
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {canEditDetails ? (
                        <>
                          <Link
                            href={`/provider/properties/${property.id}/edit`}
                            className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--forest)]"
                          >
                            {property.publication_status === "published"
                              ? "Edit live listing"
                              : "Edit details"}
                          </Link>
                          <Link
                            href={`/provider/properties/${property.id}/images`}
                            className="rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--forest)]"
                          >
                            {property.publication_status === "published"
                              ? "Manage cover photo"
                              : "Manage photos"}
                          </Link>
                        </>
                      ) : null}

                      {property.publication_status === "published" ? (
                        <Link
                          href={`/properties/${property.slug}`}
                          className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-bold text-white"
                        >
                          View public listing
                        </Link>
                      ) : canSubmit ? (
                        <form action={submitPropertyForReview}>
                          <input
                            type="hidden"
                            name="propertyId"
                            value={property.id}
                          />
                          <ActionSubmitButton
                            pendingText="Submitting…"
                            className="rounded-xl bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--ink)] transition hover:brightness-95"
                          >
                            {property.publication_status === "rejected"
                              ? "Resubmit for review"
                              : "Submit for review"}
                          </ActionSubmitButton>
                        </form>
                      ) : (
                        <span className="text-sm font-semibold text-[var(--muted)]">
                          {statusMessage(property.publication_status)}
                        </span>
                      )}
                    </div>
                  </div>

                  {property.publication_status === "draft" ||
                  property.publication_status === "rejected" ? (
                    <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--cream)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[var(--forest)]">
                          Listing readiness · {readiness.completed}/{readiness.total}
                        </p>
                        <span
                          className={[
                            "rounded-full px-3 py-1 text-xs font-bold",
                            readiness.ready
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800",
                          ].join(" ")}
                        >
                          {readiness.ready ? "Ready to submit" : "Needs work"}
                        </span>
                      </div>
                      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                        {readiness.checks.map((check) => (
                          <li
                            key={check.label}
                            className="flex items-start gap-2 text-[var(--muted)]"
                          >
                            <span
                              aria-hidden="true"
                              className={[
                                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                                check.done
                                  ? "bg-emerald-600 text-white"
                                  : "border border-amber-400 bg-white text-amber-600",
                              ].join(" ")}
                            >
                              {check.done ? "✓" : "!"}
                            </span>
                            <span
                              className={
                                check.done ? "line-through decoration-emerald-300" : ""
                              }
                            >
                              {check.label}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {property.room_types.length > 0 ? (
                    <div className="mt-6 rounded-2xl bg-[var(--cream)] p-4">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[var(--forest)]">
                          Room availability by type
                        </p>
                        <span className="text-xs text-[var(--muted)]">
                          Update each room type separately
                        </span>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        {property.room_types.map((room) => {
                          const occupiedRooms = Math.max(
                            0,
                            room.total_count - room.available_count,
                          );
                          const availabilityFreshness = getAvailabilityFreshness(
                            room.availability_updated_at,
                          );

                          return (
                            <div
                              key={room.id}
                              className="rounded-2xl border border-[var(--border)] bg-white p-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-[var(--forest)]">
                                    {room.name}
                                  </p>
                                  <p className="mt-1 text-xs text-[var(--muted)]">
                                    {currencyFormatter.format(Number(room.annual_rent))}{" "}
                                    / year · sleeps {room.capacity}
                                  </p>
                                </div>
                                <span
                                  className={[
                                    "text-xs font-semibold",
                                    availabilityFreshness.isStale
                                      ? "text-amber-700"
                                      : "text-[var(--muted)]",
                                  ].join(" ")}
                                >
                                  {availabilityFreshness.label}
                                </span>
                              </div>

                              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                                <div className="rounded-xl bg-[var(--paper)] py-2">
                                  <p className="text-lg font-bold text-[var(--forest)]">
                                    {room.total_count}
                                  </p>
                                  <p className="text-[11px] text-[var(--muted)]">
                                    Total
                                  </p>
                                </div>
                                <div className="rounded-xl bg-[var(--paper)] py-2">
                                  <p className="text-lg font-bold text-[var(--forest)]">
                                    {room.available_count}
                                  </p>
                                  <p className="text-[11px] text-[var(--muted)]">
                                    Available
                                  </p>
                                </div>
                                <div className="rounded-xl bg-[var(--paper)] py-2">
                                  <p className="text-lg font-bold text-[var(--forest)]">
                                    {occupiedRooms}
                                  </p>
                                  <p className="text-[11px] text-[var(--muted)]">
                                    Occupied
                                  </p>
                                </div>
                              </div>

                              {availabilityFreshness.isStale ? (
                                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                                  This availability is more than a week old.
                                  Confirm the room count before students rely on
                                  it.
                                </p>
                              ) : null}

                              <form
                                action={updateRoomAvailability}
                                className="mt-4 grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-[1fr_1fr_auto]"
                              >
                                <input type="hidden" name="roomTypeId" value={room.id} />
                                <label>
                                  <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                                    Total rooms
                                  </span>
                                  <input
                                    required
                                    min="1"
                                    step="1"
                                    type="number"
                                    name="totalCount"
                                    defaultValue={room.total_count}
                                    className="w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-sm"
                                  />
                                </label>
                                <label>
                                  <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                                    Available now
                                  </span>
                                  <input
                                    required
                                    min="0"
                                    step="1"
                                    type="number"
                                    name="availableCount"
                                    defaultValue={room.available_count}
                                    className="w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-sm"
                                  />
                                </label>
                                <ActionSubmitButton
                                  pendingText="Updating…"
                                  className="self-end rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--emerald)]"
                                >
                                  Update
                                </ActionSubmitButton>
                              </form>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      This property has no room types yet.{" "}
                      {canEditDetails ? (
                        <Link
                          href={`/provider/properties/${property.id}/edit`}
                          className="font-bold underline underline-offset-4"
                        >
                          Add a room type
                        </Link>
                      ) : null}
                    </p>
                  )}

                  {!isAgent ? (
                    <div className="mt-6 border-t border-[var(--border)] pt-5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                        Agent management
                      </p>

                      {assignment ? (
                        <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-[var(--cream)] p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-bold text-[var(--forest)]">
                              {assignment.providers?.display_name ?? "Assigned platform agent"}
                            </p>
                            <p className="mt-1 text-xs text-[var(--muted)]">
                              This agent can view inspection requests for this property and update room availability.
                            </p>
                          </div>
                          <form action={removeAgentFromProperty}>
                            <input type="hidden" name="propertyId" value={property.id} />
                            <ActionSubmitButton
                              pendingText="Removing…"
                              className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700"
                            >
                              Remove agent
                            </ActionSubmitButton>
                          </form>
                        </div>
                      ) : verifiedAgents.length > 0 ? (
                        <form
                          action={assignAgentToProperty}
                          className="mt-3 grid gap-3 rounded-2xl bg-[var(--cream)] p-4 sm:grid-cols-[1fr_auto]"
                        >
                          <input type="hidden" name="propertyId" value={property.id} />
                          <label>
                            <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                              Assign a verified platform agent
                            </span>
                            <select
                              required
                              name="agentProviderId"
                              defaultValue=""
                              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm"
                            >
                              <option value="" disabled>
                                Choose an agent
                              </option>
                              {verifiedAgents.map((agent) => (
                                <option key={agent.id} value={agent.id}>
                                  {agent.display_name ?? "Verified agent"}
                                </option>
                              ))}
                            </select>
                          </label>
                          <ActionSubmitButton
                            pendingText="Assigning…"
                            className="self-end rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--emerald)]"
                          >
                            Assign agent
                          </ActionSubmitButton>
                        </form>
                      ) : (
                        <p className="mt-3 rounded-2xl bg-[var(--cream)] px-4 py-3 text-sm leading-6 text-[var(--muted)]">
                          No platform-approved agents are available yet. Agent
                          access is managed by the Student Housing team.
                        </p>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-10 flex flex-wrap gap-3 border-t border-[var(--border)] pt-6">
        <Link
          href="/explore"
          className="rounded-xl border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold text-[var(--forest)]"
        >
          View marketplace
        </Link>

        <form action={signOut}>
          <button className="rounded-xl px-5 py-3 text-sm font-semibold text-[var(--muted)] underline underline-offset-4">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
