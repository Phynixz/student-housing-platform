import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import PropertyCard from "@/components/property/PropertyCard";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import ConfirmRoomHold from "@/components/booking/ConfirmRoomHold";
import RecoverRoomHold from "@/components/booking/RecoverRoomHold";
import PhysicalRoomSelection from "@/components/property/PhysicalRoomSelection";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import { signOutAndContinue } from "@/app/auth/actions";
import {
  getOpenAcademicSessionOptions,
  type OpenAcademicSession,
} from "@/lib/data/academic-session-options";
import { selectAutomaticSession } from "@/lib/booking/automatic-session";
import { getCurrentAccount } from "@/lib/data/account";
import {
  getAvailablePhysicalRooms,
  getPublishedProperties,
  RoomInventoryUnavailableError,
  type AvailablePhysicalRoom,
} from "@/lib/data/public-properties";
import { getAnnualAccommodationCost } from "@/lib/pricing/annual-accommodation-cost";
import { getUniversities, type University } from "@/lib/data/universities";
import type { StudentProperty, StudentPropertyRoomType } from "@/types/property";

type BookingStep =
  | "institution"
  | "accommodation"
  | "property"
  | "roomType"
  | "student"
  | "review";

interface BookingSearchParams {
  step?: string;
  universityId?: string;
  propertyId?: string;
  roomTypeId?: string;
  physicalRoomId?: string;
  arrangement?: string;
  profileConfirmed?: string;
}

interface BookingExperienceContentProps {
  searchParams: Promise<BookingSearchParams>;
}

interface StudentBookingProfile {
  isAuthenticated: boolean;
  isStudent: boolean;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  universityId: string | null;
  universityName: string | null;
}

const steps: BookingStep[] = [
  "institution",
  "accommodation",
  "property",
  "roomType",
  "student",
  "review",
];

const visualStages = [
  {
    id: "search",
    label: "Choose a room",
  },
  {
    id: "student",
    label: "Student details",
  },
  {
    id: "review",
    label: "Review",
  },
] as const;

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

function isBookingStep(value: string | undefined): value is BookingStep {
  return typeof value === "string" && steps.some((step) => step === value);
}

function stepHref(
  step: BookingStep,
  params: {
    universityId?: string;
    propertyId?: string;
    roomTypeId?: string;
    physicalRoomId?: string;
    profileConfirmed?: boolean;
  },
) {
  const query = new URLSearchParams({ step });

  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, String(value));
  }

  return `/book?${query.toString()}`;
}

function formatSessionDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

const stepNames: Record<BookingStep, string> = {
  institution: "University",
  accommodation: "Find a residence",
  property: "Residence details",
  roomType: "Select an exact room",
  student: "Confirm your profile",
  review: "Check cost and request a hold",
};

function ProgressIndicator({ current }: { current: BookingStep }) {
  const active = current === "review" ? 2 : current === "student" ? 1 : 0;
  return (
    <div role="group" aria-label="Booking progress" className="rounded-2xl border border-[var(--dc-line)] bg-white p-3 shadow-[var(--dc-shadow)]">
      <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--dc-muted)]">Your booking journey</p>
      <ol className="grid grid-cols-3 gap-1 lg:grid-cols-1 lg:gap-1.5">
        {visualStages.map((stage, index) => (
          <li
            key={stage.id}
            aria-current={index === active ? "step" : undefined}
            className="booking-stage flex flex-col items-start gap-1.5 sm:flex-row sm:items-center lg:px-3 lg:py-2.5"
          >
            <span className="booking-stage-number" aria-hidden="true">{index < active ? "\u2713" : index + 1}</span>
            <span>
              <span className="block">{stage.label}</span>
              {index === active ? <span className="mt-0.5 hidden text-[.68rem] font-medium text-white/80 lg:block">{stepNames[current]}</span> : null}
              {index < active ? <span className="sr-only">, complete</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BookingFrame({
  step,
  title,
  description,
  children,
}: {
  step: BookingStep;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="dc-journey flex-1">
      <section className="border-b border-[var(--dc-line)] bg-[var(--dc-mist)]">
        <div className="dc-wrap grid items-center gap-5 py-6 sm:py-9 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--dc-muted)]">
              <Link href="/explore" className="inline-flex min-h-9 items-center font-bold text-[var(--dc-action)] underline underline-offset-4">Explore homes</Link>
              <span aria-hidden="true">/</span>
              <span>Book a room</span>
            </div>
            <h1 className="dc-display mt-1 max-w-3xl text-3xl leading-tight text-[var(--dc-navy)] sm:text-5xl">{title}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--dc-muted)] sm:text-base">{description}</p>
          </div>
          <ProgressIndicator current={step} />
        </div>
      </section>
      <div className="dc-wrap py-6 sm:py-9">{children}</div>
    </main>
  );
}

function Notice({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warning" | "error";
}) {
  const toneClass =
    tone === "error"
      ? "border-red-300 bg-red-50 text-red-900"
      : tone === "warning"
        ? "border-amber-300 bg-amber-50 text-amber-950"
        : "border-[var(--border)] bg-white text-[var(--muted)]";

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-r-xl border-l-4 px-4 py-3 text-sm leading-6 ${toneClass}`}
    >
      {children}
    </div>
  );
}

function InstitutionCompatibilityNotice({
  property,
  studentProfile,
}: {
  property: StudentProperty;
  studentProfile: StudentBookingProfile;
}) {
  if (!studentProfile.isStudent || !property.universityId) {
    return null;
  }

  if (
    studentProfile.universityId &&
    studentProfile.universityId === property.universityId
  ) {
    return null;
  }

  return (
    <div className="mt-4">
      <Notice tone="warning">
        <p>
          {studentProfile.universityId
            ? `Your student profile lists ${studentProfile.universityName ?? "a different institution"}, but this property is listed under ${property.university}.`
            : `Your student profile does not have an institution saved. This property is listed under ${property.university}.`}{" "}
          The booking setup requires your profile institution and the property
          institution to match. Update your profile or choose a home at your
          institution. This review does not create a booking or payment.
        </p>
        <Link
          href="/account/profile"
          className="mt-1 inline-flex font-semibold text-[var(--forest)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
        >
          Update student profile
        </Link>
      </Notice>
    </div>
  );
}

function SelectionContext({
  university,
  session,
  sessionUnavailable,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  propertyId?: string;
  roomTypeId?: string;
}) {
  return (
    <section
      aria-label="Your selections"
      className="mb-5 grid gap-px overflow-hidden rounded-xl border border-[var(--dc-line)] bg-[var(--dc-line)] sm:grid-cols-2"
    >
      <div className="bg-white px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Institution
        </p>
        <p className="mt-1 text-sm font-semibold text-[var(--forest)]">
          {university.name}
        </p>
      </div>
      <div className="bg-white px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
          Assigned booking period
        </p>
        {session ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[var(--forest)]">
              {session.name}
              <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
                {formatSessionDate(session.starts_on)} –{" "}
                {formatSessionDate(session.ends_on)}
              </span>
            </p>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--muted)]">
              {sessionUnavailable
                ? "Booking is unavailable until a valid period is open for this institution."
                : "No booking period is open"}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function UniversityStep({
  universities,
  selectedUniversity,
  property,
  selectedRoom,
  studentProfile,
  propertyId,
  roomTypeId,
  error,
}: {
  universities: University[];
  selectedUniversity: University | null;
  property: StudentProperty | null;
  selectedRoom: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
  propertyId: string;
  roomTypeId: string;
  error: string | null;
}) {
  return (
    <BookingFrame
      step="institution"
      title="Where do you study?"
      description="Start with your institution to find approved homes near your campus."
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-6">
        <div className="dc-panel">
          {property ? (
            <div className="mb-5">
              <SelectedPropertySummary
                property={property}
                room={selectedRoom}
                studentProfile={studentProfile}
                eyebrow="From property details"
              />
            </div>
          ) : null}
          {error ? (
            <div className="mb-5">
              <Notice tone="error">{error}</Notice>
            </div>
          ) : null}
          {propertyId && selectedUniversity ? (
            <div className="mb-5">
              <Notice>
                This home is listed under {selectedUniversity.name}. Choosing a
                different institution will clear this home selection.
              </Notice>
            </div>
          ) : null}
          {universities.length === 0 ? (
            <Notice tone="warning">
              No institutions are available to select right now. Try again
              later or browse approved homes from the explore page.
            </Notice>
          ) : (
            <form action="/book" method="get" className="max-w-xl">
              <input type="hidden" name="step" value={propertyId ? "roomType" : "accommodation"} />
              {propertyId ? (
                <input type="hidden" name="propertyId" value={propertyId} />
              ) : null}
              {roomTypeId ? (
                <input type="hidden" name="roomTypeId" value={roomTypeId} />
              ) : null}
              <label
                htmlFor="booking-university"
                className="mb-2 block text-sm font-bold text-[var(--forest)]"
              >
                Institution
              </label>
              <UniversitySearchSelect
                universities={universities}
                id="booking-university"
                name="universityId"
                valueMode="id"
                value={selectedUniversity?.id ?? ""}
                required
                placeholder="Search by institution, city or state"
                inputClassName="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--forest)] outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
              />
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                Select your university from the suggestions.
              </p>
              <button
                type="submit"
                className="dc-button mt-5"
              >
                Continue to homes
              </button>
            </form>
          )}
          {!propertyId && studentProfile.isStudent && studentProfile.universityId && studentProfile.universityName ? (
            <Link href={stepHref("accommodation", { universityId: studentProfile.universityId })}
              className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--dc-action)] underline decoration-[var(--dc-highlight)] underline-offset-4">
              Continue with {studentProfile.universityName}
            </Link>
          ) : null}
        </div>

        <aside className="dc-panel bg-[var(--dc-mist)]">
          <h2 className="font-serif text-2xl font-medium text-[var(--ink)]">Already found a home?</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Open its property page to check rooms for the current booking period or request an optional inspection.</p>
          <Link href="/explore" className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-[var(--dc-action)] underline underline-offset-4">Browse residences</Link>
        </aside>
      </div>
    </BookingFrame>
  );
}

function AccommodationStep({
  university,
  properties,
  session,
  sessionUnavailable,
  selectedProperty,
  selectedRoom,
  studentProfile,
  invalidSelection,
}: {
  university: University;
  properties: StudentProperty[];
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  selectedProperty: StudentProperty | null;
  selectedRoom: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
  invalidSelection: boolean;
}) {
  return (
    <BookingFrame
      step="accommodation"
      title="Browse approved homes"
      description={`Compare published homes for ${university.name}. Choose a home first, then compare the room types and annual costs listed for it.`}
    >
      <SelectionContext
        university={university}
        session={session}
        sessionUnavailable={sessionUnavailable}
        propertyId={selectedProperty?.id}
        roomTypeId={selectedRoom?.id}
      />
      {selectedProperty ? (
        <div className="mb-6">
          <SelectedPropertySummary
            property={selectedProperty}
            room={selectedRoom}
            studentProfile={studentProfile}
            eyebrow="Your current selection"
          />
        </div>
      ) : null}
      <div className="mb-6">
        <p className="text-sm leading-6 text-[var(--muted)]">
          These homes are approved and published. Availability shown is listing
          information only—not a reservation or confirmed capacity.
        </p>
      </div>

      {invalidSelection ? (
        <div className="mb-5">
          <Notice tone="error">
            The selected home or room type is no longer available in the
            published listing. Choose a current home below.
          </Notice>
        </div>
      ) : null}

      {properties.length === 0 ? (
        <div className="border-y border-dashed border-[var(--border)] py-10">
          <h2 className="font-serif text-2xl font-semibold text-[var(--forest)]">
            No approved homes are listed for this institution yet.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">
            We do not have published property details for {university.name} in
            the current listing data. Try another institution or check back later.
          </p>
          <Link
            href="/explore"
            className="mt-5 inline-flex font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
          >
            Explore all approved homes
          </Link>
        </div>
      ) : (
        <>
          <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
            {properties.map((property, index) => {
              const hasAvailableRoomType = property.roomTypes.some(
                (room) => room.availableRooms > 0,
              );
              const isSelected = selectedProperty?.id === property.id;

              return (
                <div key={property.id} className="min-w-0">
                  <PropertyCard
                    property={property}
                    compact
                    imagePriority={index === 0}
                    primaryAction={
                      <Link
                        href={stepHref("roomType", {
                          universityId: university.id,
                          propertyId: property.id,
                          roomTypeId: isSelected ? selectedRoom?.id : undefined,
                        })}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                      >
                        {isSelected
                          ? "Continue to rooms"
                          : hasAvailableRoomType
                            ? "Choose a room"
                            : "View rooms"}
                      </Link>
                    }
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
    </BookingFrame>
  );
}

function SelectedPropertySummary({
  property,
  room,
  studentProfile,
  eyebrow,
}: {
  property: StudentProperty;
  room: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
  eyebrow: string;
}) {
  const coverImage = property.images[0];

  return (
    <div className="grid min-w-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-white sm:grid-cols-[minmax(12rem,0.8fr)_1.2fr]">
      <div className="relative min-h-48 bg-[var(--cream)] sm:min-h-56">
        {coverImage ? (
          <Image
            src={coverImage.url}
            alt={coverImage.altText || `${property.name} accommodation`}
            fill
            loading="eager"
            sizes="(min-width: 640px) 40vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full min-h-48 items-center justify-center px-6 text-center text-sm text-[var(--muted)]">
            No property photo available
          </div>
        )}
      </div>
      <div className="flex flex-col justify-center p-5 sm:p-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--emerald)]">
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-2xl font-semibold text-[var(--forest)]">
          {property.name}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {property.area} · {property.university}
        </p>
        <p className="mt-2 text-sm font-medium text-[var(--forest)]">
          {room
            ? `Selected room type: ${room.name}`
            : "Choose a physical room to continue."}
        </p>
        <Link
          href={`/properties/${property.slug}`}
          className="mt-4 inline-flex min-h-10 w-fit items-center text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
        >
          View full property details
        </Link>
        <InstitutionCompatibilityNotice
          property={property}
          studentProfile={studentProfile}
        />
      </div>
    </div>
  );
}

function PropertyStep({
  university,
  session,
  sessionUnavailable,
  property,
  selectedRoom,
  studentProfile,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  property: StudentProperty;
  selectedRoom: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
}) {
  const browseHref = stepHref("accommodation", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: selectedRoom?.id,
  });
  const roomTypeHref = stepHref("roomType", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: selectedRoom?.id,
  });
  return (
    <BookingFrame
      step="property"
      title="Choose your home"
      description="Confirm the published property you want. Choose one of its verified physical rooms; the agency's open period for this institution is assigned automatically."
    >
      <SelectionContext
        university={university}
        session={session}
        sessionUnavailable={sessionUnavailable}
        propertyId={property.id}
        roomTypeId={selectedRoom?.id}
      />
      <SelectedPropertySummary
        property={property}
        room={selectedRoom}
        studentProfile={studentProfile}
        eyebrow="Selected home"
      />

      <div className="mt-6 grid gap-5 border-t border-[var(--border)] pt-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="border-l-2 border-[#e8622c] pl-4">
          <p className="text-sm font-semibold text-[var(--forest)]">
            Choose a physical room next
          </p>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
            Physical room availability is checked for the assigned booking period.
            No room-type summary is used to infer availability. Choosing a room
            does not create a hold or booking.
          </p>
        </div>
        <Link
          href={roomTypeHref}
          className="inline-flex min-h-12 items-center justify-center bg-[#102a56] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
        >
          Choose a physical room
        </Link>
      </div>

      <Link
        href={browseHref}
        className="mt-7 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
      >
        ← Browse other homes
      </Link>
    </BookingFrame>
  );
}

function RoomTypeStep({
  university,
  session,
  sessionUnavailable,
  property,
  physicalRooms,
  selectedPhysicalRoom,
  studentProfile,
  invalidRoomSelection,
  requestedPhysicalRoomId,
  arrangement,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  property: StudentProperty;
  physicalRooms: AvailablePhysicalRoom[];
  selectedPhysicalRoom: AvailablePhysicalRoom | null;
  studentProfile: StudentBookingProfile;
  invalidRoomSelection: boolean;
  requestedPhysicalRoomId?: string;
  arrangement?: string;
}) {
  const propertyHref = stepHref("property", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: selectedPhysicalRoom?.room_type_id,
    physicalRoomId: selectedPhysicalRoom?.room_id,
  });
  if (!session) {
    return (
      <BookingFrame
        step="roomType"
        title="Rooms are not available to book yet"
        description="The agency needs to open a booking period before room availability can be confirmed."
      >
        <SelectionContext
          university={university}
          session={null}
          sessionUnavailable={sessionUnavailable}
          propertyId={property.id}
        />
        <SelectedPropertySummary
          property={property}
          room={null}
          studentProfile={studentProfile}
          eyebrow="Your chosen home"
        />
        <div className="mt-6">
          <Notice tone="warning">
            No open booking period could be confirmed for this residence.
            No room is held or booked during this step.
          </Notice>
          <Link
            href="/explore"
            className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
          >
            Explore other homes
          </Link>
        </div>
      </BookingFrame>
    );
  }

  const availablePhysicalRooms = physicalRooms.filter(
    (room) => room.property_id === property.id,
  );

  return (
    <BookingFrame
      step="roomType"
      title="Choose a physical room"
      description="Compare individual rooms, see the features and annual cost, and choose the room you want to review."
    >
      <SelectionContext
        university={university}
        session={session}
        sessionUnavailable={sessionUnavailable}
        propertyId={property.id}
        roomTypeId={selectedPhysicalRoom?.room_type_id}
      />
      <SelectedPropertySummary
        property={property}
        room={
          property.roomTypes.find(
            (room) => room.id === selectedPhysicalRoom?.room_type_id,
          ) ?? null
        }
        studentProfile={studentProfile}
        eyebrow="Your chosen home"
      />

      <div className="mb-5 mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-[var(--muted)]">
          All prices are for one full academic year. Required fees are included
          in the total; optional fees are shown separately. Room availability is
          specific to the assigned booking period.
        </p>
        <Link
          href={propertyHref}
          className="shrink-0 text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
        >
          Change home
        </Link>
      </div>

      {invalidRoomSelection ? (
        <div className="mb-5">
          <Notice tone="error">
            That physical room is no longer available for this session. Choose
            another verified room below.
          </Notice>
        </div>
      ) : null}
      {invalidRoomSelection && requestedPhysicalRoomId ? (
        <RecoverRoomHold roomId={requestedPhysicalRoomId} sessionId={session.id} />
      ) : null}

      <PhysicalRoomSelection
        propertyId={property.id}
        propertyName={property.name}
        propertySlug={property.slug}
        universityId={university.id}
        rooms={availablePhysicalRooms}
        roomTypes={property.roomTypes}
        selectedRoomId={selectedPhysicalRoom?.room_id}
        arrangement={arrangement}
        inBooking
      />
    </BookingFrame>
  );
}

function StudentDetailsStep({
  university,
  session,
  property,
  room,
  physicalRoom,
  studentProfile,
}: {
  university: University;
  session: OpenAcademicSession | null;
  property: StudentProperty;
  room: StudentPropertyRoomType;
  physicalRoom: AvailablePhysicalRoom;
  studentProfile: StudentBookingProfile;
}) {
  const studentHref = stepHref("student", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: room.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const reviewHref = stepHref("review", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: room.id,
    physicalRoomId: physicalRoom.room_id,
    profileConfirmed: true,
  });
  const roomHref = stepHref("roomType", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: room.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const profileHref = `/account/profile?next=${encodeURIComponent(studentHref)}`;
  const signInHref = `/login?next=${encodeURIComponent(studentHref)}`;
  const signUpParams = new URLSearchParams({
    accountType: "student",
    next: studentHref,
  });
  const signUpHref = `/signup?${signUpParams.toString()}`;
  const institutionMatches =
    studentProfile.isStudent &&
    studentProfile.universityId === university.id;

  return (
    <BookingFrame
      step="student"
      title="Confirm your student details"
      description="Check the student profile linked to your account before reviewing the exact room."
    >
      <SelectionContext
        university={university}
        session={session}
        sessionUnavailable={false}
        propertyId={property.id}
        roomTypeId={room.id}
      />
      <SelectedPropertySummary
        property={property}
        room={room}
        studentProfile={studentProfile}
        eyebrow="Your selected accommodation"
      />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="dc-panel">
          <h2 className="font-serif text-2xl font-medium text-[#102a56]">
            Student profile
          </h2>
          {studentProfile.isAuthenticated && studentProfile.isStudent ? (
            <dl className="mt-5 divide-y divide-[var(--border)]">
              <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Full name
                </dt>
                <dd className="text-sm font-semibold text-[var(--forest)]">
                  {studentProfile.fullName || "Not provided"}
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Email
                </dt>
                <dd className="text-sm font-semibold text-[var(--forest)]">
                  {studentProfile.email || "Not provided"}
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Phone
                </dt>
                <dd className="text-sm font-semibold text-[var(--forest)]">
                  {studentProfile.phone || "Not provided"}
                </dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Institution
                </dt>
                <dd className="text-sm font-semibold text-[var(--forest)]">
                  {studentProfile.universityName || "Not selected"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              {studentProfile.isAuthenticated
                ? "This booking requires a student account. Switch accounts to continue with your selected room."
                : "Sign in or create a student account to review your profile and continue. Your selected room and assigned booking period are preserved."}
            </p>
          )}

        </section>

        <aside className="border-t-2 border-[#102a56] bg-white p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Selected physical room
          </p>
          <p className="mt-3 font-serif text-2xl text-[#102a56]">
            Room {physicalRoom.room_code}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {property.name} · {room.name}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {physicalRoom.occupancy_arrangement === "private"
              ? "Private room"
              : `Shared room · ${physicalRoom.available_units} of ${physicalRoom.max_occupancy} places open`}
          </p>

          {!studentProfile.isAuthenticated ? (
            <div className="mt-5 space-y-3">
              <Link
                href={signInHref}
                className="inline-flex min-h-12 w-full items-center justify-center bg-[#102a56] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1a3a70]"
              >
                Sign in to continue
              </Link>
              <Link
                href={signUpHref}
                className="inline-flex min-h-11 w-full items-center justify-center border border-[#102a56] px-4 py-2.5 text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]"
              >
                Create a student account
              </Link>
            </div>
          ) : studentProfile.isStudent && institutionMatches ? (
            <Link
              href={reviewHref}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center bg-[#e8622c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#cc4d1f]"
            >
              Continue to booking review
            </Link>
          ) : studentProfile.isStudent ? (
            <div className="mt-5">
              <Notice tone="warning">
                Your student profile must list {university.name} to continue
                with this property.
              </Notice>
              <Link
                href={profileHref}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center border border-[#102a56] px-4 py-2.5 text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]"
              >
                Update student profile
              </Link>
            </div>
          ) : (
            <form action={signOutAndContinue} className="mt-5">
              <input type="hidden" name="next" value={studentHref} />
              <button
                type="submit"
                className="inline-flex min-h-11 w-full items-center justify-center border border-[#102a56] px-4 py-2.5 text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]"
              >
                Switch to a student account
              </button>
            </form>
          )}
        </aside>
      </div>

      <Link
        href={roomHref}
        className="mt-6 inline-flex min-h-10 items-center text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
      >
        ← Change physical room
      </Link>
    </BookingFrame>
  );
}

function ReviewStep({
  university,
  session,
  sessionUnavailable,
  property,
  room,
  physicalRoom,
  studentProfile,
  missingSession,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  property: StudentProperty;
  room: StudentPropertyRoomType;
  physicalRoom: AvailablePhysicalRoom;
  studentProfile: StudentBookingProfile;
  missingSession: boolean;
}) {
  const backHref = stepHref("student", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: room.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const { requiredFees, optionalFees, total } =
    getAnnualAccommodationCost(room);
  const coverImage = property.images[0];
  const propertyDetailsParams = new URLSearchParams({
    roomTypeId: room.id,
    universityId: university.id,
    physicalRoomId: physicalRoom.room_id,
  });

  const propertyDetailsHref = `/properties/${property.slug}?${propertyDetailsParams.toString()}`;
  const studentHref = stepHref("student", {
    universityId: university.id,
    propertyId: property.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const signInHref = `/login?next=${encodeURIComponent(studentHref)}`;
  const signUpParams = new URLSearchParams({
    accountType: "student",
    next: studentHref,
  });
  const signUpHref = `/signup?${signUpParams.toString()}`;

  return (
    <BookingFrame
      step="review"
      title="Review your exact room selection"
      description="Check the room, automatically assigned accommodation dates and required annual cost before requesting a temporary hold."
    >
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <InstitutionCompatibilityNotice
            property={property}
            studentProfile={studentProfile}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <p className="text-sm font-semibold text-[var(--forest)]">
              Booking summary
            </p>
            <Link
              href={backHref}
              className="text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
            >
              ← Student details
            </Link>
          </div>

          <dl className="divide-y divide-[var(--border)]">
            <div className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]">
              <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Institution
              </dt>
              <dd className="text-sm font-semibold text-[var(--forest)]">
                {university.name}
              </dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]">
              <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Assigned booking period
              </dt>
              <dd className="text-sm font-semibold text-[var(--forest)]">
                {session
                  ? `${session.name} · ${formatSessionDate(session.starts_on)} – ${formatSessionDate(session.ends_on)}`
                  : "Not selected"}
              </dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]">
              <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Property
              </dt>
              <dd className="text-sm font-semibold text-[var(--forest)]">
                {property.name}
                <span className="mt-1 block font-normal text-[var(--muted)]">
                  {property.area} · {property.university}
                </span>
              </dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]">
              <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                Room type
              </dt>
              <dd className="text-sm font-semibold text-[var(--forest)]">
                {room.name}
                <span className="mt-1 block font-normal text-[var(--muted)]">
                  Room {physicalRoom.room_code} ·{" "}
                  {physicalRoom.occupancy_arrangement === "private"
                    ? "private, one occupant"
                    : `shared, up to ${physicalRoom.max_occupancy} occupants`}
                </span>
                {physicalRoom.feature_keys.length > 0 ? (
                  <span className="mt-1 block font-normal capitalize text-[var(--muted)]">
                    Features:{" "}
                    {physicalRoom.feature_keys
                      .map((key) => key.replaceAll("_", " "))
                      .join(", ")}
                  </span>
                ) : null}
              </dd>
            </div>
          </dl>

          {coverImage ? (
            <div className="relative mt-5 aspect-[16/7] overflow-hidden border border-[var(--border)] bg-[var(--cream)]">
              <Image
                src={coverImage.url}
                alt={coverImage.altText || `${property.name} accommodation`}
                fill
                loading="eager"
                sizes="(min-width: 1024px) 60vw, 100vw"
                className="object-cover"
              />
            </div>
          ) : null}

          {missingSession ? (
            <div className="mt-6">
              <Notice tone="warning">
                <p>
                  {sessionUnavailable
                    ? "No open booking period could be confirmed. The agency must open one before booking can proceed."
                    : "No booking period is open. You can still review these prices."}
                </p>
              </Notice>
            </div>
          ) : null}

          <div className="mt-6 rounded-xl border border-[var(--dc-line)] bg-[var(--dc-mist)] p-4">
            <p className="text-sm font-semibold text-[var(--forest)]">
              Annual payment, one transaction
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              The full annual amount is paid in one transaction; monthly
              instalments are not offered. Continue to checkout after holding
              your room. Inspection is optional, and agreement signing
              is not a prerequisite.
            </p>
          </div>

          <p className="mt-5 text-xs leading-5 text-[var(--muted)]">
            This exact-room selection is not a hold. Availability may change
            before checkout. This review does not create a booking or accept
            payment.
          </p>
        </div>

        <aside className="dc-panel xl:sticky xl:top-24">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Annual cost breakdown
          </p>
          <div className="mt-4 divide-y divide-[var(--border)]">
            <div className="flex items-start justify-between gap-4 py-3">
              <span className="text-sm text-[var(--muted)]">
                Annual rent · {room.name}
              </span>
              <span className="text-sm font-semibold tabular-nums text-[var(--forest)]">
                {currencyFormatter.format(room.annualRent)}
              </span>
            </div>
            {requiredFees.map((fee, index) => (
              <div
                key={`${fee.label}-${fee.amount}-${index}`}
                className="flex items-start justify-between gap-4 py-3"
              >
                <span className="text-sm text-[var(--muted)]">{fee.label}</span>
                <span className="text-sm font-semibold tabular-nums text-[var(--forest)]">
                  {currencyFormatter.format(fee.amount)}
                </span>
              </div>
            ))}
            {optionalFees.map((fee, index) => (
              <div
                key={`${fee.label}-${fee.amount}-${index}`}
                className="flex items-start justify-between gap-4 py-3"
              >
                <span className="text-sm text-[var(--muted)]">
                  {fee.label} <span className="text-xs">(optional)</span>
                </span>
                <span className="text-sm tabular-nums text-[var(--muted)]">
                  {currencyFormatter.format(fee.amount)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-[var(--dc-mist)] p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              {room.feeUnavailable ? "Subtotal before service fee" : "Required annual total"}
            </p>
            <p className="mt-1 font-serif text-3xl font-semibold tabular-nums text-[var(--forest)]">
              {currencyFormatter.format(total)}
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              {room.feeUnavailable ? "Service fee estimate unavailable. Checkout requires a valid quote." : "The De Crown Service Fee is based on annual rent only. Checkout confirms the final amount."}
            </p>
            {optionalFees.length > 0 ? (
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                Optional fees are shown separately and are not included.
              </p>
            ) : null}
          </div>
          {session && studentProfile.isStudent && studentProfile.universityId === university.id ? (
            <ConfirmRoomHold roomId={physicalRoom.room_id} sessionId={session.id} />
          ) : !studentProfile.isStudent && !studentProfile.isAuthenticated ? (
            <div className="mt-5 space-y-3">
              <p className="text-sm leading-5 text-[var(--muted)]">
                Sign in or create a student account to continue. Your exact
                room and session will be kept for review.
              </p>
              <Link
                href={signInHref}
                className="inline-flex min-h-12 w-full items-center justify-center bg-[#102a56] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1a3a70]"
              >
                Sign in to continue
              </Link>
              <Link
                href={signUpHref}
                className="inline-flex min-h-11 w-full items-center justify-center border border-[#102a56] px-4 py-2.5 text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]"
              >
                Create a student account
              </Link>
            </div>
          ) : !studentProfile.isStudent ? (
            <p role="alert" className="mt-5 text-sm leading-6 text-[var(--muted)]">
              This reservation requires a student account. Sign out and
              continue with a student account; the selected room will remain
              identified in this review link.
            </p>
          ) : (
            <p className="mt-5 text-sm text-[var(--muted)]">
              Update your student profile to this institution before holding this room.
            </p>
          )}
          <Link
            href={propertyDetailsHref}
            className="mt-4 inline-flex text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
          >
            Return to property details
          </Link>
        </aside>
      </div>
    </BookingFrame>
  );
}

export default async function BookingExperienceContent({
  searchParams,
}: BookingExperienceContentProps) {
  const params = await searchParams;
  const requestedStep = params.step === "session"
    ? params.propertyId
      ? "roomType"
      : params.universityId
        ? "accommodation"
        : "institution"
    : isBookingStep(params.step)
      ? params.step
      : "institution";
  const retryHref = params.step || params.propertyId || params.universityId
    ? stepHref(requestedStep, {
        universityId: params.universityId,
        propertyId: params.propertyId,
        roomTypeId: params.roomTypeId,
        physicalRoomId: params.physicalRoomId,
        profileConfirmed: params.profileConfirmed === "true",
      })
    : "/book";
  const [universities, propertyResult, account] = await Promise.all([
    getUniversities(),
    getPublishedProperties(),
    getCurrentAccount(),
  ]);
  if (propertyResult.status === "inventory_unavailable") {
    return <main className="flex-1"><InventoryUnavailable retryHref={retryHref} /></main>;
  }
  const properties = propertyResult.properties;
  const studentProfile: StudentBookingProfile = {
    isAuthenticated: Boolean(account.user),
    isStudent: account.profile?.role === "student",
    fullName: account.profile?.full_name ?? null,
    email: account.user?.email ?? null,
    phone: account.profile?.phone ?? null,
    universityId: account.profile?.university_id ?? null,
    universityName:
      universities.find(
        (item) => item.id === account.profile?.university_id,
      )?.name ?? null,
  };
  const propertyFromQuery = properties.find(
    (property) => property.id === params.propertyId,
  );
  const universityIdFromQuery =
    propertyFromQuery?.universityId ??
    params.universityId ??
    universities.find(
      (university) =>
        university.name.toLowerCase() ===
        propertyFromQuery?.university.toLowerCase(),
    )?.id;
  const university = universities.find(
    (item) => item.id === universityIdFromQuery,
  );
  const propertyMatchesUniversity =
    propertyFromQuery &&
    university &&
    (propertyFromQuery.universityId
      ? propertyFromQuery.universityId === university.id
      : propertyFromQuery.university.toLowerCase() ===
        university.name.toLowerCase());
  let selectedProperty = propertyMatchesUniversity
    ? propertyFromQuery
    : null;
  let initialSelectedRoom = selectedProperty?.roomTypes.find(
    (room) => room.id === params.roomTypeId && room.availableRooms > 0,
  ) ?? null;
  const selectedUniversity = university ?? null;
  let propertyId = selectedProperty?.id ?? "";
  let roomTypeId = initialSelectedRoom?.id ?? "";
  const universityError =
    params.universityId && !university
      ? "Choose an institution from the directory."
      : null;
  let invalidPreselection =
    Boolean(params.propertyId) &&
    (!selectedProperty ||
      (Boolean(params.roomTypeId) && !initialSelectedRoom));

  if (requestedStep === "institution" || !selectedUniversity) {
    return (
      <>
        <UniversityStep
          universities={universities}
          selectedUniversity={selectedUniversity}
          property={selectedProperty}
          selectedRoom={initialSelectedRoom}
          studentProfile={studentProfile}
          propertyId={propertyId}
          roomTypeId={roomTypeId}
          error={
            universityError ??
            (requestedStep !== "institution"
              ? "Select an institution before choosing accommodation."
              : null)
          }
        />
      </>
    );
  }

  const sessionOptions = await getOpenAcademicSessionOptions(selectedUniversity.id);
  const selectedSession =
    sessionOptions.status === "available"
      ? selectAutomaticSession(sessionOptions.sessions, selectedUniversity.id)
      : null;
  let sessionScopedProperties = properties;
  if (selectedSession) {
    const sessionPropertyResult = await getPublishedProperties(selectedSession.id);
    if (sessionPropertyResult.status === "inventory_unavailable") {
      return <main className="flex-1"><InventoryUnavailable retryHref={retryHref} /></main>;
    }

    sessionScopedProperties = sessionPropertyResult.properties;
    selectedProperty = sessionScopedProperties.find(
      (property) => property.id === selectedProperty?.id,
    ) ?? null;
    initialSelectedRoom = selectedProperty?.roomTypes.find(
      (room) => room.id === params.roomTypeId && room.availableRooms > 0,
    ) ?? null;
    propertyId = selectedProperty?.id ?? "";
    roomTypeId = initialSelectedRoom?.id ?? "";
    invalidPreselection =
      Boolean(params.propertyId) &&
      (!selectedProperty ||
        (Boolean(params.roomTypeId) && !initialSelectedRoom));
  }
  const sessionUnavailable =
    sessionOptions.status !== "available" || !selectedSession;
  const reviewSessionUnavailable =
    sessionOptions.status !== "available" || !selectedSession;

  const needsPhysicalRoomInventory =
    requestedStep === "roomType" ||
    requestedStep === "student" ||
    requestedStep === "review";
  let physicalRooms: AvailablePhysicalRoom[] = [];
  if (selectedSession && selectedProperty && needsPhysicalRoomInventory) {
    try {
      physicalRooms = await getAvailablePhysicalRooms(
        selectedSession.id,
        selectedProperty.id,
        studentProfile.isStudent,
      );
    } catch (error) {
      if (error instanceof RoomInventoryUnavailableError) {
        return <main className="flex-1"><InventoryUnavailable retryHref={retryHref} /></main>;
      }
      throw error;
    }
  }
  const selectedPhysicalRoom = physicalRooms.find(
    (room) =>
      room.room_id === params.physicalRoomId &&
      room.property_id === selectedProperty?.id,
  ) ?? null;
  const selectedRoom = selectedPhysicalRoom
    ? selectedProperty?.roomTypes.find(
        (room) => room.id === selectedPhysicalRoom.room_type_id,
      ) ?? null
    : initialSelectedRoom;
  const invalidPhysicalRoom =
    Boolean(params.physicalRoomId) && !selectedPhysicalRoom;

  const institutionProperties = sessionScopedProperties.filter(
    (property) =>
      property.universityId
        ? property.universityId === selectedUniversity.id
        : property.university.toLowerCase() ===
          selectedUniversity.name.toLowerCase(),
  );

  if (requestedStep === "accommodation") {
    return (
      <AccommodationStep
        university={selectedUniversity}
        properties={institutionProperties}
        session={selectedSession}
        sessionUnavailable={sessionUnavailable}
        selectedProperty={selectedProperty}
        selectedRoom={selectedRoom}
        studentProfile={studentProfile}
        invalidSelection={invalidPreselection}
      />
    );
  }

  if (requestedStep === "property") {
    if (!selectedProperty) {
      return (
        <AccommodationStep
          university={selectedUniversity}
          properties={institutionProperties}
          session={selectedSession}
          sessionUnavailable={sessionUnavailable}
          selectedProperty={null}
          selectedRoom={null}
          studentProfile={studentProfile}
          invalidSelection={Boolean(params.propertyId)}
        />
      );
    }

    return (
      <PropertyStep
        university={selectedUniversity}
        session={selectedSession}
        sessionUnavailable={sessionUnavailable}
        property={selectedProperty}
        selectedRoom={selectedRoom}
        studentProfile={studentProfile}
      />
    );
  }

  if (requestedStep === "roomType") {
    if (!selectedProperty) {
      return (
        <AccommodationStep
          university={selectedUniversity}
          properties={institutionProperties}
          session={selectedSession}
          sessionUnavailable={sessionUnavailable}
          selectedProperty={null}
          selectedRoom={null}
          studentProfile={studentProfile}
          invalidSelection={Boolean(params.propertyId)}
        />
      );
    }

    return (
      <RoomTypeStep
        university={selectedUniversity}
        session={selectedSession}
        sessionUnavailable={sessionUnavailable}
        property={selectedProperty}
        physicalRooms={physicalRooms}
        selectedPhysicalRoom={selectedPhysicalRoom}
        studentProfile={studentProfile}
        invalidRoomSelection={invalidPhysicalRoom}
        requestedPhysicalRoomId={params.physicalRoomId}
        arrangement={params.arrangement}
      />
    );
  }

  if (!selectedProperty) {
    return (
      <AccommodationStep
        university={selectedUniversity}
        properties={institutionProperties}
        session={selectedSession}
        sessionUnavailable={sessionUnavailable}
        selectedProperty={null}
        selectedRoom={null}
        studentProfile={studentProfile}
        invalidSelection={Boolean(params.propertyId)}
      />
    );
  }

  if (!selectedRoom || !selectedPhysicalRoom) {
    return (
      <RoomTypeStep
        university={selectedUniversity}
        session={selectedSession}
        sessionUnavailable={reviewSessionUnavailable}
        property={selectedProperty}
        physicalRooms={physicalRooms}
        selectedPhysicalRoom={null}
        studentProfile={studentProfile}
        invalidRoomSelection={invalidPhysicalRoom}
        requestedPhysicalRoomId={params.physicalRoomId}
        arrangement={params.arrangement}
      />
    );
  }

  if (
    requestedStep === "student" ||
    (requestedStep === "review" &&
      (params.profileConfirmed !== "true" ||
        !studentProfile.isStudent ||
        studentProfile.universityId !== selectedUniversity.id))
  ) {
    return (
      <StudentDetailsStep
        university={selectedUniversity}
        session={selectedSession}
        property={selectedProperty}
        room={selectedRoom}
        physicalRoom={selectedPhysicalRoom}
        studentProfile={studentProfile}
      />
    );
  }

  return (
    <ReviewStep
      university={selectedUniversity}
      session={selectedSession}
      sessionUnavailable={sessionUnavailable}
      property={selectedProperty}
      room={selectedRoom}
      physicalRoom={selectedPhysicalRoom}
      studentProfile={studentProfile}
      missingSession={!selectedSession}
    />
  );
}
