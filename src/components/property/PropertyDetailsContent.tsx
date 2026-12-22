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

export interface PropertyDetailsContentProps {
  roomsOnly?: boolean;
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    roomTypeId?: string;
    universityId?: string;
    physicalRoomId?: string;
    arrangement?: string;
    search?: string;
  }>;
}

export default async function PropertyDetailsContent({
  params,
  searchParams,
  roomsOnly = false,
}: PropertyDetailsContentProps) {
  const [{ slug }, journeyContext] = await Promise.all([params, searchParams]);
  const propertyHref = `/properties/${encodeURIComponent(slug)}`;
  const retryParams = new URLSearchParams();
  for (const key of ["roomTypeId", "universityId", "physicalRoomId", "arrangement"] as const) {
    const value = journeyContext[key];
    if (typeof value === "string" && value) retryParams.set(key, value);
  }
  const query = retryParams.size ? "?" + retryParams : "";
  const roomsHref = propertyHref + "/rooms" + query;
  const overviewHref = propertyHref + query;
  const retryHref = roomsOnly ? roomsHref : overviewHref;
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
  const sessionFormAction = roomsHref;

  const availability = (
    <div className="residence-availability">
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
  );
  if (roomsOnly) {
    return (
      <div className="student-residence dc-wrap">
        <Link className="student-text-link" href={overviewHref}>← Back to {property.name}</Link>
        <header className="room-page-title">
          <div>
            <p className="student-overline">{property.university} · {property.area}</p>
            <h1>Choose a room at {property.name}</h1>
          </div>
          {availability}
        </header>
        {!inventoryUnavailable && selectedSession && universityId ? (
          <PhysicalRoomSelection propertyId={property.id} propertyName={property.name} propertySlug={property.slug}
            universityId={universityId} rooms={physicalRooms} roomTypes={property.roomTypes}
            selectedRoomId={journeyContext.physicalRoomId} arrangement={journeyContext.arrangement}
            search={typeof journeyContext.search === "string" ? journeyContext.search.slice(0,80) : ""} />
        ) : null}
      </div>
    );
  }

  return (
    <div className="student-residence dc-wrap">
      <Link className="student-text-link" href="/explore">← Back to Explore</Link>
      <header className="residence-heading">
        <div>
          <p>{property.area} · {property.university}</p>
          <h1>{property.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <SavePropertyButton propertyId={property.id} propertySlug={property.slug} propertyName={property.name} initiallySaved={initiallySaved ?? false} variant="light" presentation="compact" />
          <ComparePropertyButton property={property} presentation="label" />
        </div>
      </header>
      <nav aria-label="Property sections" className="residence-sections">
        <a href="#residence-overview">Overview</a>
        <a href="#photos">Photos</a>
        <a href="#amenities">Amenities</a>
        <a href="#location">Location</a>
        <a href="#annual-costs-heading">Costs</a>
        <a href="#property-inspection">Inspection</a>
        <Link className="residence-next" href={roomsHref}>Available rooms →</Link>
      </nav>
      <div className="residence-grid">
        <section id="photos" aria-label="Photographs">
          <PropertyGallery images={property.images} propertyName={property.name} />
        </section>
        <aside id="availability" aria-label="Cost and room availability" className="residence-summary">
          <p className="student-overline">{roomCosts.some(({room}) => room.feeUnavailable) ? "Annual subtotal from" : "Required annual cost from"}</p>
          <strong>{Number.isFinite(lowestRequiredTotal) ? currencyFormatter.format(lowestRequiredTotal) : "Unavailable"}</strong>
          <a className="student-text-link" href="#annual-costs-heading">See rent and fees</a>
          {availability}
          {!inventoryUnavailable && selectedSession && (
            <p role="status">
              {physicalRooms.length === 0 ? "No rooms are currently available to select. Please check back later."
                : physicalRooms.length + (physicalRooms.length === 1 ? " verified room available" : " verified rooms available")}
            </p>
          )}
          <Link href={roomsHref} className="dc-button">{physicalRooms.length ? "Choose a room" : "Check room availability"} <span aria-hidden="true">→</span></Link>
          <a href="#property-inspection" className="dc-button-outline">Request an inspection</a>
          <p>Inspections are optional and do not reserve a room.</p>
        </aside>
        <div className="residence-sections-body">
          <section id="residence-overview">
            <h2>Overview</h2>
            {property.verified && <p className="residence-verified">✓ Reviewed by De Crown Agency</p>}
            <p className="whitespace-pre-line">{property.description || "No description has been provided yet."}</p>
          </section>
          <section id="amenities">
            <h2>Amenities and utilities</h2>
            {facilityItems.length ? <ul>{facilityItems.map(item => <li key={item}>{item}</li>)}</ul> : <p>No amenities listed.</p>}
          </section>
          <section id="location">
            <h2>Location</h2>
            <p><strong>{property.area}</strong> · {property.university}</p>
            <p>{property.distanceFromCampus}</p>
          </section>
          <section id="important-information">
            <h2>Important information</h2>
            {property.securityDetails && <p><strong>Security </strong>{property.securityDetails}</p>}
            {property.connectivityDetails && <p><strong>Connectivity </strong>{property.connectivityDetails}</p>}
            <p>Choose a specific room to start a booking. A hold is temporary. You’ll see your confirmed room in My bookings after allocation.</p>
          </section>
            <section aria-labelledby="annual-costs-heading">
              <h2
                id="annual-costs-heading"
                className="scroll-mt-24 font-serif text-3xl text-[var(--ink)]"
              >
                Annual cost by room type
              </h2>
              <div className="mt-4 divide-y divide-[#e2dccf] border-y border-[#e2dccf]">
                {roomCosts.map(({ room, requiredFees, optionalFees, total }, index) => (
                  <details
                    key={room.id}
                    open={index === 0}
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


          <section id="property-inspection">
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

          </section>
          <ReportPropertyForm propertyId={property.id} propertySlug={property.slug} />
        </div>
      </div>
    </div>
  );
}
