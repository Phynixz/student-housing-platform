import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";

import InspectionRequestForm from "@/components/property/InspectionRequestForm";
import PhysicalRoomSelection from "@/components/property/PhysicalRoomSelection";
import PropertyGallery from "@/components/property/PropertyGallery";
import { ComparePropertyButton } from "@/components/property/PropertyComparisonControls";
import ReportPropertyForm from "@/components/property/ReportPropertyForm";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import { getCurrentAccount } from "@/lib/data/account";
import { getOpenAcademicSessionOptions } from "@/lib/data/academic-session-options";
import { selectAutomaticSession } from "@/lib/booking/automatic-session";
import {
  getAvailablePhysicalRooms,
  getPublishedPropertyBySlug,
  RoomInventoryUnavailableError,
} from "@/lib/data/public-properties";
import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";
import { isPropertySaved } from "@/lib/data/student-saved-properties";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

interface PropertyDetailsContentProps {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    roomTypeId?: string;
    universityId?: string;
    physicalRoomId?: string;
    arrangement?: string;
  }>;
}

export default async function PropertyDetailsContent({
  params,
  searchParams,
}: PropertyDetailsContentProps) {
  const [{ slug }, journeyContext] = await Promise.all([params, searchParams]);
  const propertyHref = `/properties/${encodeURIComponent(slug)}`;
  const retryParams = new URLSearchParams();
  for (const key of ["roomTypeId", "universityId", "physicalRoomId", "arrangement"] as const) {
    const value = journeyContext[key];
    if (typeof value === "string" && value) retryParams.set(key, value);
  }
  const retryHref = retryParams.size ? `${propertyHref}?${retryParams}` : propertyHref;
  const [property, account] = await Promise.all([
    getPublishedPropertyBySlug(slug, undefined, { allowMissingInventory: true }),
    getCurrentAccount(),
  ]);

  if (!property) notFound();

  const isStudent = account.profile?.role === "student";
  const initiallySaved = isStudent ? await isPropertySaved(property.id).catch(() => null) : false;
  const universityId = property.universityId;
  const sessionOptions = universityId && !property.inventoryUnavailable
    ? await getOpenAcademicSessionOptions(universityId)
    : null;
  const selectedSession =
    sessionOptions?.status === "available" && universityId
      ? selectAutomaticSession(sessionOptions.sessions, universityId)
      : null;

  let physicalRooms: Awaited<ReturnType<typeof getAvailablePhysicalRooms>> = [];
  let inventoryUnavailable = Boolean(property.inventoryUnavailable);
  if (selectedSession) {
    try {
      physicalRooms = await getAvailablePhysicalRooms(
        selectedSession.id,
        property.id,
        account.profile?.role === "student",
      );
    } catch (error) {
      if (!(error instanceof RoomInventoryUnavailableError)) throw error;
      inventoryUnavailable = true;
    }
  }

  await io();

  const roomCosts = property.roomTypes.map((room) => ({
    room,
    ...getAnnualAccommodationCost(room),
  }));
  const lowestRequiredTotal = Math.min(...roomCosts.map((room) => room.total));
  const facilityItems = [...new Set([...property.facilities, ...property.utilities])];
  const sessionFormAction = `/properties/${encodeURIComponent(property.slug)}`;

  return (
    <section className="bg-[#f2f6fb] pb-16 pt-4 sm:pb-24 sm:pt-7">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/explore"
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-1 text-sm font-semibold text-[#244f7c] hover:text-[#102a56] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#102a56]"
        >
          ← Back to Explore
        </Link>

        <header className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#526982]">
              <span className="font-semibold text-[var(--ink)]">{property.university}</span>
              {" · "}{property.area}
              {property.distanceFromCampus !== "Distance not provided" ? ` · ${property.distanceFromCampus}` : ""}
            </p>
            <h1 className="mt-2 max-w-4xl break-words font-serif text-[clamp(2.3rem,5.5vw,4.5rem)] font-medium leading-[1.06] tracking-tight text-[#102a56]">{property.name}</h1>
            {property.verified ? <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#e0f2e9] px-3 py-1.5 text-xs font-semibold text-[#245b45]"><span aria-hidden="true">✓</span> Reviewed by De Crown Agency</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SavePropertyButton propertyId={property.id} propertySlug={property.slug} propertyName={property.name} initiallySaved={initiallySaved ?? false} variant="light" presentation="compact" />
            <ComparePropertyButton property={property} presentation="label" />
          </div>
        </header>
        <nav aria-label="Property sections" className="mb-5 flex flex-wrap items-center gap-2 text-sm font-semibold text-[#214b76]">
          <a href="#availability" className="inline-flex min-h-10 items-center rounded-full border border-[#d4e1ee] bg-white px-4 hover:bg-[#e9f2fb]">Rooms & availability</a>
          <a href="#annual-costs-heading" className="inline-flex min-h-10 items-center rounded-full border border-[#d4e1ee] bg-white px-4 hover:bg-[#e9f2fb]">Annual costs</a>
          <a href="#residence-overview" className="inline-flex min-h-10 items-center rounded-full border border-[#d4e1ee] bg-white px-4 hover:bg-[#e9f2fb]">About</a>
          <a href="#property-inspection" className="inline-flex min-h-10 items-center rounded-full border border-[#d4e1ee] bg-white px-4 hover:bg-[#e9f2fb]">Inspection</a>
        </nav>

        <div className="grid items-start gap-5 min-[820px]:grid-cols-[minmax(0,1fr)_minmax(19rem,.46fr)] lg:gap-6">
          <PropertyGallery images={property.images.slice(0, 5)} propertyName={property.name} />
          <aside id="availability" aria-label="Cost and room availability" className="scroll-mt-24 overflow-hidden rounded-[1.75rem] border border-[#dce6f1] bg-white shadow-[0_18px_45px_-30px_rgba(16,42,86,0.4)]">
            <div className="bg-[#123760] px-6 py-6 text-white sm:px-7">
              <p className="text-xs font-semibold text-[#f2c572]">{roomCosts.some(({room}) => room.feeUnavailable) ? "Annual subtotal from" : "Required annual cost from"}</p>
              <p className="mt-1 font-serif text-3xl font-medium tabular-nums">{currencyFormatter.format(lowestRequiredTotal)}</p>
              <a href="#annual-costs-heading" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-white underline decoration-white/45 underline-offset-4">See rent and fees</a>
            </div>
            <div className="p-5 sm:p-6">
            <div>
              <p className="block text-xs font-semibold text-[#102a56]">
                Room availability
              </p>
              {inventoryUnavailable ? (
                <div role="status" className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  <p>Room availability is temporarily unavailable.</p>
                  <Link href={retryHref} className="mt-2 inline-flex min-h-10 items-center font-semibold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4">Check again</Link>
                </div>
              ) : selectedSession ? (
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Booking period: {selectedSession.name}.
                </p>
              ) : sessionOptions?.status === "available" ? (
                <p role="status" className="mt-2 text-sm leading-6 text-slate-600">
                  No academic session is currently open for {property.university}.
                  Room availability cannot be confirmed until a session opens.
                </p>
              ) : sessionOptions?.status === "migration_unavailable" ? (
                <p role="status" className="mt-2 text-sm leading-6 text-slate-600">
                  Session data is temporarily unavailable. No room availability
                  is being assumed.
                </p>
              ) : sessionOptions ? (
                <div role="status" className="mt-2">
                  <p className="text-sm leading-6 text-slate-600">
                    Sign in with a student account to view sessions and room availability.
                  </p>
                  <Link
                    href={`/login?next=${encodeURIComponent(sessionFormAction)}`}
                    className="mt-3 inline-flex min-h-10 items-center border border-[#102a56] px-4 text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]"
                  >
                    Sign in to view rooms
                  </Link>
                </div>
              ) : (
                <p role="status" className="mt-2 text-sm leading-6 text-slate-600">
                  An academic session is not linked to this residence.
                </p>
              )}
            </div>

            {!inventoryUnavailable && selectedSession ? (
              <div role="status" className="mt-4">
                {physicalRooms.length > 0 ? (
                  <p className="text-sm font-semibold text-[#245b3e]">
                    {physicalRooms.length} verified{" "}
                    {physicalRooms.length === 1 ? "room has" : "rooms have"} open
                    capacity for {selectedSession.name}.
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-slate-600">
                    No rooms are currently available to select. Please check back later.
                  </p>
                )}
              </div>
            ) : null}

            {selectedSession && physicalRooms.length > 0 ? (
              <a
                href="#physical-rooms"
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#f2c572] px-5 py-3 text-sm font-bold text-[var(--ink)] hover:bg-[#f7d599] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]"
              >
                Choose from {physicalRooms.length} verified{" "}
                {physicalRooms.length === 1 ? "room" : "rooms"}
              </a>
            ) : null}

            </div>
          </aside>
        </div>

        {!inventoryUnavailable ? <div className="mt-8 rounded-[1.75rem] border border-[#dce6f1] bg-white px-5 pb-5 sm:px-8 sm:pb-8">
          {selectedSession && universityId ? (
            <PhysicalRoomSelection
              propertyId={property.id}
              propertyName={property.name}
              propertySlug={property.slug}
              universityId={universityId}
              rooms={physicalRooms}
              roomTypes={property.roomTypes}
              selectedRoomId={journeyContext.physicalRoomId}
              arrangement={journeyContext.arrangement}
            />
          ) : (
            <section
              id="physical-rooms"
              className="scroll-mt-24 border-y border-[#e2dccf] py-8"
            >
              <h2 className="mt-2 font-serif text-2xl text-[#102a56]">
                Rooms are not available to book yet
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Room availability will appear when the agency opens a booking period.
              </p>
            </section>
          )}
        </div> : null}

        <section id="residence-overview" className="mt-6 scroll-mt-24 rounded-[1.75rem] border border-[#dce6f1] bg-white px-5 py-7 sm:px-8 sm:py-9">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div>
              <h2 className="font-serif text-3xl text-[var(--ink)]">About the residence</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[var(--muted)] sm:text-base">{property.description || "The agency has not added a description for this residence yet."}</p>
            </div>
            <div className="border-t border-[var(--border)] pt-5 md:border-l md:border-t-0 md:pl-7 md:pt-0">
              <h3 className="text-sm font-bold text-[var(--ink)]">Facilities and utilities</h3>
              {facilityItems.length ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {facilityItems.map((facility) => <li key={facility} className="rounded-full border border-[var(--border)] bg-[var(--paper)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]">{facility}</li>)}
                </ul>
              ) : <p className="mt-2 text-sm text-[var(--muted)]">Facilities have not been provided.</p>}
              {property.securityDetails ? <p className="mt-4 text-sm leading-6 text-[var(--muted)]"><strong className="text-[var(--ink)]">Security </strong>{property.securityDetails}</p> : null}
              {property.connectivityDetails ? <p className="mt-2 text-sm leading-6 text-[var(--muted)]"><strong className="text-[var(--ink)]">Connectivity </strong>{property.connectivityDetails}</p> : null}
            </div>
          </div>
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,.48fr)]">
          <div className="min-w-0 rounded-[1.75rem] border border-[#dce6f1] bg-white p-5 sm:p-8">
            <section aria-labelledby="annual-costs-heading">
              <h2
                id="annual-costs-heading"
                className="scroll-mt-24 font-serif text-3xl text-[var(--ink)]"
              >
                Annual cost by room type
              </h2>
              <div className="mt-4 divide-y divide-[#e2dccf] border-y border-[#e2dccf]">
                {roomCosts.map(({ room, requiredFees, optionalFees, total }) => (
                  <details
                    key={room.id}
                    open
                    className="group py-4"
                  >
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]">
                      <span>
                        <span className="block font-semibold capitalize text-[#102a56]">
                          {room.name}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {currencyFormatter.format(room.annualRent)} annual rent
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          {room.feeUnavailable ? "Subtotal before service fee" : "Required annual total"}
                        </span>
                        <span className="mt-1 block font-semibold tabular-nums text-[#102a56]">
                          {currencyFormatter.format(total)}
                        </span>
                      </span>
                    </summary>
                    <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex justify-between gap-4 text-sm">
                        <dt className="text-slate-600">Annual rent · required</dt>
                        <dd className="shrink-0 tabular-nums text-[#102a56]">
                          {currencyFormatter.format(room.annualRent)}
                        </dd>
                      </div>
                      {[...requiredFees, ...optionalFees].map((fee, index) => (
                        <div
                          key={`${room.id}-${fee.label}-${index}`}
                          className="flex justify-between gap-4 text-sm"
                        >
                          <dt className="text-slate-600">
                            {fee.label}
                            {fee.required ? " · required" : " · optional"}
                          </dt>
                          <dd className="shrink-0 tabular-nums text-[#102a56]">
                            {currencyFormatter.format(fee.amount)}
                          </dd>
                        </div>
                      ))}
                      {optionalFees.length > 0 ? (
                        <p className="pt-1 text-xs text-slate-500">
                          Optional fees are shown separately and are not part of
                          the required total.
                        </p>
                      ) : null}
                    </dl>
                  </details>
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Prices shown are annual. A room review is not a reservation;
                the server checks the exact room again before a hold.
              </p>
            </section>

            <div className="mt-8">
              <ReportPropertyForm
                propertyId={property.id}
                propertySlug={property.slug}
              />
            </div>
          </div>

          <aside id="property-inspection" className="scroll-mt-24">
            <p className="mb-3 px-1 text-sm leading-6 text-[#526982]">Inspections are optional and do not reserve a room.</p>
            <div>
              <InspectionRequestForm
                propertyId={property.id}
                propertySlug={property.slug}
                propertyName={property.name}
                initialRoomTypeId={journeyContext.roomTypeId}
                universityId={universityId}
                sessionId={selectedSession?.id}
                roomTypes={property.roomTypes.map((room) => ({
                  id: room.id,
                  name: room.name,
                  annualRent: room.annualRent,
                  availableRooms: physicalRooms.filter((physicalRoom) => physicalRoom.room_type_id === room.id).length,
                }))}
                availabilityUnavailable={inventoryUnavailable || !selectedSession}
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
