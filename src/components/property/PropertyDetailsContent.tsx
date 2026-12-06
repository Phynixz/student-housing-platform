import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";

import InspectionRequestForm from "@/components/property/InspectionRequestForm";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import PhysicalRoomSelection from "@/components/property/PhysicalRoomSelection";
import PropertyGallery from "@/components/property/PropertyGallery";
import ReportPropertyForm from "@/components/property/ReportPropertyForm";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import { getCurrentAccount } from "@/lib/data/account";
import { getOpenAcademicSessionOptions } from "@/lib/data/academic-session-options";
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
  maximumFractionDigits: 0,
});

interface PropertyDetailsContentProps {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    roomTypeId?: string;
    universityId?: string;
    sessionId?: string;
    physicalRoomId?: string;
    arrangement?: string;
  }>;
}

export default async function PropertyDetailsContent({
  params,
  searchParams,
}: PropertyDetailsContentProps) {
  const [{ slug }, journeyContext] = await Promise.all([params, searchParams]);
  const [property, account] = await Promise.all([
    getPublishedPropertyBySlug(slug, journeyContext.sessionId).catch((error: unknown) => {
      if (error instanceof RoomInventoryUnavailableError) return "inventory_unavailable" as const;
      throw error;
    }),
    getCurrentAccount(),
  ]);

  if (property === "inventory_unavailable") {
    return <InventoryUnavailable retryHref={`/properties/${encodeURIComponent(slug)}`} />;
  }
  if (!property) notFound();

  const initiallySaved =
    account.profile?.role === "student"
      ? await isPropertySaved(property.id)
      : false;
  const universityId = property.universityId;
  const sessionOptions = universityId
    ? await getOpenAcademicSessionOptions(universityId)
    : null;
  const selectedSession =
    sessionOptions?.status === "available"
      ? sessionOptions.sessions.find(
          (session) => session.id === journeyContext.sessionId,
        )
      : undefined;

  let physicalRooms: Awaited<ReturnType<typeof getAvailablePhysicalRooms>> = [];
  if (selectedSession) {
    try {
      physicalRooms = await getAvailablePhysicalRooms(
        selectedSession.id,
        property.id,
        account.profile?.role === "student",
      );
    } catch (error) {
      if (error instanceof RoomInventoryUnavailableError) {
        return <InventoryUnavailable retryHref={`/properties/${encodeURIComponent(slug)}`} />;
      }
      throw error;
    }
  }

  await io();

  const roomCosts = property.roomTypes.map((room) => ({
    room,
    ...getAnnualAccommodationCost(room),
  }));
  const lowestRent = Math.min(...property.roomTypes.map((room) => room.annualRent));
  const highestRent = Math.max(...property.roomTypes.map((room) => room.annualRent));
  const lowestRequiredTotal = Math.min(...roomCosts.map((room) => room.total));
  const facilityItems = [...new Set([...property.facilities, ...property.utilities])];
  const sessionFormAction = `/properties/${encodeURIComponent(property.slug)}`;

  return (
    <section className="bg-[#fbf8f2] py-7 sm:py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/explore"
          className="inline-flex min-h-8 items-center text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#102a56]"
        >
          ← Back to Explore
        </Link>

        <div className="mt-5 grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)] lg:gap-10">
          <div className="min-w-0">
            <PropertyGallery images={property.images.slice(0, 5)} propertyName={property.name} />

            <div className="mt-6 border-b border-[#e2dccf] pb-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-600">
                <span className="font-semibold text-[#102a56]">{property.university}</span>
                <span aria-hidden="true">·</span>
                <span>{property.area}</span>
                {property.distanceFromCampus !== "Distance not provided" ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{property.distanceFromCampus}</span>
                  </>
                ) : null}
                <span className="border border-[#d8e6dc] bg-[#f3f8f3] px-2 py-1 font-semibold text-[#245b3e]">
                  {property.verified ? "Verified listing" : "Published listing"}
                </span>
              </div>
              <h1 className="mt-3 max-w-3xl font-serif text-3xl font-medium leading-tight tracking-tight text-[#102a56] sm:text-4xl">
                {property.name}
              </h1>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 sm:text-base">
                {property.description}
              </p>
            </div>

            <section className="grid gap-6 py-6 sm:grid-cols-2">
              <div>
                <h2 className="text-sm font-semibold text-[#102a56]">
                  Residence facilities
                </h2>
                {facilityItems.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {facilityItems.map((facility) => (
                      <li
                        key={facility}
                        className="flex items-start gap-2.5 text-sm text-slate-600"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#e8622c]"
                        />
                        {facility}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Facilities have not been added to this listing yet.
                  </p>
                )}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#102a56]">
                  Listing review
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {property.verified
                    ? "This residence has passed the platform's listing review. Physical-room availability is checked separately for each academic session."
                    : "Review the residence details and room information before proceeding."}
                </p>
                {property.securityDetails ? (
                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    <strong className="text-[#102a56]">Security: </strong>
                    {property.securityDetails}
                  </p>
                ) : null}
                {property.connectivityDetails ? (
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    <strong className="text-[#102a56]">Connectivity: </strong>
                    {property.connectivityDetails}
                  </p>
                ) : null}
              </div>
            </section>
          </div>

          <aside className="border-t-2 border-[#102a56] bg-white p-5 sm:p-6 lg:sticky lg:top-24">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
              Residence details
            </p>
            <p className="mt-3 text-xs font-medium text-slate-500">
              Annual rent range
            </p>
            <p className="mt-1 font-serif text-2xl font-medium tabular-nums text-[#102a56]">
              {lowestRent === highestRent
                ? currencyFormatter.format(lowestRent)
                : `${currencyFormatter.format(lowestRent)} – ${currencyFormatter.format(highestRent)}`}
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Required annual total starts at{" "}
              <strong className="text-[#102a56]">
                {currencyFormatter.format(lowestRequiredTotal)}
              </strong>
              . Choose a room below to see its fee breakdown.
            </p>

            <div className="mt-5 border-y border-slate-200 py-5">
              <label
                htmlFor="property-session"
                className="block text-xs font-semibold text-[#102a56]"
              >
                Academic session
              </label>
              {sessionOptions?.status === "available" &&
              sessionOptions.sessions.length > 0 ? (
                <form action={sessionFormAction} method="get" className="mt-2">
                  {journeyContext.sessionId && !selectedSession ? (
                    <p role="alert" className="mb-2 text-sm leading-5 text-[#8a3519]">
                      That session is no longer open. Choose another session
                      before checking room availability.
                    </p>
                  ) : null}
                  {journeyContext.roomTypeId ? (
                    <input
                      type="hidden"
                      name="roomTypeId"
                      value={journeyContext.roomTypeId}
                    />
                  ) : null}
                  <select
                    id="property-session"
                    name="sessionId"
                    defaultValue={selectedSession?.id ?? ""}
                    required
                    className="w-full border border-slate-200 bg-white px-3 py-3 text-sm text-[#102a56] outline-none focus:border-[#102a56] focus:ring-2 focus:ring-[#102a56]/15"
                  >
                    <option value="" disabled>
                      Select an open session
                    </option>
                    {sessionOptions.sessions.map((session) => (
                      <option key={session.id} value={session.id}>
                        {session.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="mt-3 min-h-11 w-full bg-[#102a56] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
                  >
                    {selectedSession ? "Update session" : "Check rooms for this session"}
                  </button>
                </form>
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
                    Sign in to choose a session
                  </Link>
                </div>
              ) : (
                <p role="status" className="mt-2 text-sm leading-6 text-slate-600">
                  An academic session is not linked to this residence.
                </p>
              )}
            </div>

            <div role="status" aria-live="polite" className="mt-4 min-h-12">
              {selectedSession ? (
                physicalRooms.length > 0 ? (
                  <p className="text-sm font-semibold text-[#245b3e]">
                    {physicalRooms.length} verified{" "}
                    {physicalRooms.length === 1 ? "room has" : "rooms have"} open
                    capacity for {selectedSession.name}.
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-slate-600">
                    No verified rooms have open capacity for {selectedSession.name}.
                  </p>
                )
              ) : (
                <p className="text-sm text-slate-600">
                  Select a session to check room availability.
                </p>
              )}
            </div>

            {selectedSession && physicalRooms.length > 0 ? (
              <a
                href="#physical-rooms"
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center bg-[#e8622c] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cc4d1f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]"
              >
                Choose from {physicalRooms.length} verified{" "}
                {physicalRooms.length === 1 ? "room" : "rooms"}
              </a>
            ) : null}

            <div className="mt-5 border-t border-slate-200 pt-4">
              <SavePropertyButton
                propertyId={property.id}
                propertySlug={property.slug}
                propertyName={property.name}
                initiallySaved={initiallySaved}
                variant="light"
              />
              <a
                href="#inspection-request"
                className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]"
              >
                See optional inspection details
              </a>
            </div>
          </aside>
        </div>

        <div className="mt-10">
          {selectedSession && universityId ? (
            <PhysicalRoomSelection
              propertyId={property.id}
              propertyName={property.name}
              propertySlug={property.slug}
              universityId={universityId}
              sessionId={selectedSession.id}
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
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
                Physical-room selection
              </p>
              <h2 className="mt-2 font-serif text-2xl text-[#102a56]">
                Choose a session to see rooms
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Only verified physical rooms with open capacity for the selected
                academic session can be reviewed and reserved.
              </p>
            </section>
          )}
        </div>

        <div className="mt-10 grid items-start gap-10 border-t border-[#e2dccf] pt-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div>
            <section aria-labelledby="annual-costs-heading">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
                Pricing
              </p>
              <h2
                id="annual-costs-heading"
                className="mt-2 font-serif text-2xl text-[#102a56]"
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
                          Required annual total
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

          <aside className="border-t-2 border-[#102a56] pt-5">
            <h2 className="font-serif text-xl text-[#102a56]">
              Request an inspection
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Inspections are optional and do not reserve a room.
            </p>
            <div className="mt-4">
              <InspectionRequestForm
                propertyId={property.id}
                propertySlug={property.slug}
                propertyName={property.name}
                initialRoomTypeId={journeyContext.roomTypeId}
                universityId={universityId}
                sessionId={journeyContext.sessionId}
                roomTypes={property.roomTypes.map((room) => ({
                  id: room.id,
                  name: room.name,
                  annualRent: room.annualRent,
                  availableRooms: room.availableRooms,
                }))}
              />
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
