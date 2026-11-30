import Image from "next/image";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";

import InspectionRequestForm from "@/components/property/InspectionRequestForm";
import ReportPropertyForm from "@/components/property/ReportPropertyForm";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import { getAvailabilityFreshness } from "@/lib/availability";
import { getCurrentAccount } from "@/lib/data/account";
import { getPublishedPropertyBySlug } from "@/lib/data/public-properties";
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
  }>;
}

export default async function PropertyDetailsContent({
  params,
  searchParams,
}: PropertyDetailsContentProps) {
  const [{ slug }, journeyContext] = await Promise.all([params, searchParams]);
  const [property, account] = await Promise.all([
    getPublishedPropertyBySlug(slug),
    getCurrentAccount(),
  ]);

  if (!property) {
    notFound();
  }

  const initiallySaved =
    account.profile?.role === "student"
      ? await isPropertySaved(property.id)
      : false;

  const availabilityLabel =
    property.availability === "occupied"
      ? "Fully occupied"
      : property.availability === "limited"
        ? `${property.availableRooms} rooms left`
        : `${property.availableRooms} rooms available`;
  const bookingUniversityId =
    property.universityId ?? journeyContext.universityId;

  await io();
  const availabilityFreshness = getAvailabilityFreshness(
    property.availabilityUpdatedAt,
  );
  const facilityItems = [...new Set([...property.facilities, ...property.utilities])];

  return (
    <>
      <section className="bg-[var(--cream)] py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <Link
            href="/explore"
            className="text-sm font-semibold text-[var(--emerald)]"
          >
            ← Back to explore
          </Link>

          <div className="mt-6 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[var(--forest)]">
                  {property.verified ? "Verified listing" : "Listing"}
                </span>

                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[var(--emerald)]">
                  {availabilityLabel}
                </span>
              </div>

              <h1 className="mt-4 text-4xl font-bold tracking-tight text-[var(--forest)] sm:text-5xl">
                {property.name}
              </h1>

              <div className="mt-4 border-l-2 border-[var(--gold)] pl-4">
                <p className="text-sm font-semibold text-[var(--forest)]">
                  {property.area} · {property.university}
                </p>
                {property.distanceFromCampus !== "Distance not provided" ? (
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {property.distanceFromCampus}
                  </p>
                ) : null}
              </div>

              <p className="mt-6 max-w-3xl text-base leading-7 text-[var(--muted)]">
                {property.description}
              </p>
            </div>

            <div className="rounded-3xl bg-[var(--forest)] p-6 text-white">
              <p className="text-sm font-semibold text-white/70">
                Starting annual rent
              </p>
              <p className="mt-2 text-4xl font-bold">
                {currencyFormatter.format(property.annualRent)}
              </p>
              <p className="mt-3 text-sm text-white/65">
                Review each room type’s fees and required annual total below.
              </p>

              <div className="mt-6">
                <SavePropertyButton
                  propertyId={property.id}
                  propertySlug={property.slug}
                  propertyName={property.name}
                  initiallySaved={initiallySaved}
                />
              </div>
            </div>
          </div>

          {property.images.length > 0 ? (
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {property.images.slice(0, 5).map((image, index) => (
                <div
                  key={image.id}
                  className={[
                    "relative overflow-hidden rounded-2xl border border-white/30 bg-white",
                    index === 0
                      ? "aspect-[16/10] sm:col-span-2 lg:row-span-2 lg:aspect-auto lg:min-h-[420px]"
                      : "aspect-[4/3]",
                  ].join(" ")}
                >
                  <Image
                    src={image.url}
                    alt={image.altText || `${property.name} photo ${index + 1}`}
                    fill
                    priority={index === 0}
                    sizes={
                      index === 0
                        ? "(min-width: 1024px) 50vw, 100vw"
                        : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    }
                    className="object-cover"
                  />
                  {index === 0 ? (
                    <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-[var(--forest)]">
                      Cover photo
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-3xl border border-dashed border-[var(--border)] bg-white/60 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-[var(--muted)]">
                Property photos have not been added yet.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="bg-[var(--paper)] py-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 lg:grid-cols-[1.15fr_0.85fr] lg:px-8">
          <div className="space-y-8">
            <section className="rounded-3xl border border-[var(--border)] bg-white p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
                Property overview
              </p>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2 grid grid-cols-3 gap-3 rounded-2xl bg-[var(--cream)] p-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-[var(--forest)]">{property.totalRooms}</p>
                    <p className="mt-1 text-xs font-medium text-[var(--muted)]">Total rooms</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[var(--forest)]">{property.availableRooms}</p>
                    <p className="mt-1 text-xs font-medium text-[var(--muted)]">Available</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-[var(--forest)]">{property.occupiedRooms}</p>
                    <p className="mt-1 text-xs font-medium text-[var(--muted)]">Occupied</p>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Room types
                  </p>
                  <ul className="mt-3 grid gap-2">
                    {property.roomTypes.map((room) => {
                      const cost = getAnnualAccommodationCost(room);
                      const bookingParams = new URLSearchParams({
                        step: "roomType",
                        propertyId: property.id,
                        roomTypeId: room.id,
                      });

                      if (bookingUniversityId) {
                        bookingParams.set("universityId", bookingUniversityId);
                      }

                      if (journeyContext.sessionId) {
                        bookingParams.set("sessionId", journeyContext.sessionId);
                      }

                      return (
                        <li
                          key={room.id}
                          className="rounded-2xl bg-[var(--cream)] px-4 py-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold capitalize text-[var(--forest)]">
                                {room.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--muted)]">
                                Sleeps {room.capacity} · {room.availableRooms} of{" "}
                                {room.totalRooms} listed available
                              </p>
                            </div>
                            <p className="font-bold text-[var(--forest)]">
                              {currencyFormatter.format(room.annualRent)}
                              <span className="text-xs font-medium text-[var(--muted)]">
                                {" "}
                                annual rent
                              </span>
                            </p>
                          </div>

                          <div className="mt-4 border-t border-[var(--border)] pt-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
                              Annual cost breakdown
                            </p>
                            <dl className="mt-2 space-y-2 text-sm">
                              <div className="flex justify-between gap-3">
                                <dt className="text-[var(--muted)]">Annual rent</dt>
                                <dd className="font-medium tabular-nums text-[var(--forest)]">
                                  {currencyFormatter.format(room.annualRent)}
                                </dd>
                              </div>
                              {cost.requiredFees.map((fee, index) => (
                                <div
                                  key={`${fee.label}-${fee.amount}-${index}`}
                                  className="flex justify-between gap-3"
                                >
                                  <dt className="text-[var(--muted)]">
                                    {fee.label} · required
                                  </dt>
                                  <dd className="font-medium tabular-nums text-[var(--forest)]">
                                    {currencyFormatter.format(fee.amount)}
                                  </dd>
                                </div>
                              ))}
                              {cost.optionalFees.map((fee, index) => (
                                <div
                                  key={`${fee.label}-${fee.amount}-${index}`}
                                  className="flex justify-between gap-3"
                                >
                                  <dt className="text-[var(--muted)]">
                                    {fee.label} · optional
                                  </dt>
                                  <dd className="font-medium tabular-nums text-[var(--forest)]">
                                    {currencyFormatter.format(fee.amount)}
                                  </dd>
                                </div>
                              ))}
                              <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 font-bold text-[var(--forest)]">
                                <dt>Required annual total</dt>
                                <dd className="tabular-nums">
                                  {currencyFormatter.format(cost.total)}
                                </dd>
                              </div>
                            </dl>
                            {cost.optionalFees.length > 0 ? (
                              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                                Optional fees are shown separately and are not
                                included in the required total.
                              </p>
                            ) : null}
                          </div>

                          {room.availableRooms > 0 ? (
                            <Link
                              href={`/book?${bookingParams.toString()}`}
                              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                            >
                              Continue to booking review
                            </Link>
                          ) : (
                            <p className="mt-4 text-xs text-[var(--muted)]">
                              Not listed as available for selection
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
                    Reviewing a room type does not reserve a room. Inspection
                    is optional.
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Availability last updated
                  </p>
                  <p
                    className={[
                      "mt-2 font-semibold",
                      availabilityFreshness.isStale
                        ? "text-amber-700"
                        : "text-[var(--forest)]",
                    ].join(" ")}
                  >
                    {availabilityFreshness.label}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {availabilityFreshness.dateLabel}
                  </p>
                  {availabilityFreshness.isStale ? (
                    <p className="mt-2 text-xs leading-5 text-amber-700">
                      Availability has not been updated recently. Confirm with
                      the property contact before making plans or payments.
                    </p>
                  ) : (
                    <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                      Room availability can change. Confirm it again before
                      making a payment.
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-[var(--border)] bg-white p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
                Facilities and utilities
              </p>

              {facilityItems.length > 0 ? (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {facilityItems.map((item) => (
                    <div
                      key={item}
                      className="rounded-2xl bg-[var(--cream)] px-4 py-3 text-sm font-semibold text-[var(--forest)]"
                    >
                      {item}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--muted)]">
                  No facilities have been added to this listing yet.
                </p>
              )}
              {property.securityDetails ? (
                <div className="mt-6 rounded-2xl bg-[var(--cream)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Security
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--forest)]">
                    {property.securityDetails}
                  </p>
                </div>
              ) : null}
              {property.connectivityDetails ? (
                <div className="mt-3 rounded-2xl bg-[var(--cream)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Connectivity
                  </p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[var(--forest)]">
                    {property.connectivityDetails}
                  </p>
                </div>
              ) : null}
            </section>

            <section className="rounded-3xl border border-[var(--border)] bg-white p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
                Cost breakdown by room type
              </p>

              <div className="mt-6 space-y-4">
                {property.roomTypes.map((room) => {
                  const totalRequired = room.fees
                    .filter((fee) => fee.required)
                    .reduce((total, fee) => total + fee.amount, 0);

                  return (
                    <div
                      key={room.id}
                      className="rounded-2xl border border-[var(--border)] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold capitalize text-[var(--forest)]">
                            {room.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--muted)]">
                            {room.availableRooms} of {room.totalRooms} rooms
                            available
                          </p>
                        </div>
                        <p className="font-bold text-[var(--forest)]">
                          {currencyFormatter.format(totalRequired)}
                          <span className="text-xs font-medium text-[var(--muted)]">
                            {" "}
                            required
                          </span>
                        </p>
                      </div>

                      <div className="mt-3 divide-y divide-[var(--border)]">
                        {room.fees.map((fee) => (
                          <div
                            key={`${room.id}-${fee.label}-${fee.amount}`}
                            className="flex items-center justify-between gap-4 py-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[var(--forest)]">
                                {fee.label}
                              </p>
                              <p className="mt-0.5 text-xs text-[var(--muted)]">
                                {fee.required ? "Required" : "Optional"}
                              </p>
                            </div>
                            <p className="text-sm font-bold text-[var(--forest)]">
                              {currencyFormatter.format(fee.amount)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-5 rounded-2xl bg-[var(--cream)] px-4 py-3 text-xs leading-5 text-[var(--muted)]">
                Review a room type’s annual cost before continuing. Inspection
                is optional and does not reserve accommodation.
              </p>
            </section>

            <section className="rounded-3xl border border-[var(--border)] bg-white p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
                Trust status
              </p>

              <h2 className="mt-3 text-2xl font-bold text-[var(--forest)]">
                {property.verified
                  ? "This listing has passed platform review."
                  : "Verification is pending."}
              </h2>

              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                Verification reflects the platform review status. Review the
                property details and annual cost; an inspection is optional.
              </p>
            </section>

            <ReportPropertyForm
              propertyId={property.id}
              propertySlug={property.slug}
            />
          </div>

          <aside>
            <div className="lg:sticky lg:top-24">
              <InspectionRequestForm
                propertyId={property.id}
                propertySlug={property.slug}
                propertyName={property.name}
                initialRoomTypeId={journeyContext.roomTypeId}
                universityId={bookingUniversityId}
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
      </section>
    </>
  );
}
