import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import PropertyCard from "@/components/property/PropertyCard";
import InventoryUnavailable from "@/components/property/InventoryUnavailable";
import ConfirmRoomHold from "@/components/booking/ConfirmRoomHold";
import RecoverRoomHold from "@/components/booking/RecoverRoomHold";
import PhysicalRoomSelection from "@/components/property/PhysicalRoomSelection";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import {
  getOpenAcademicSessionOptions,
  type OpenAcademicSession,
} from "@/lib/data/academic-session-options";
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
  | "session"
  | "accommodation"
  | "property"
  | "roomType"
  | "review";

interface BookingSearchParams {
  step?: string;
  universityId?: string;
  sessionId?: string;
  propertyId?: string;
  roomTypeId?: string;
  physicalRoomId?: string;
}

interface BookingExperienceContentProps {
  searchParams: Promise<BookingSearchParams>;
}

interface StudentBookingProfile {
  isAuthenticated: boolean;
  isStudent: boolean;
  universityId: string | null;
  universityName: string | null;
}

const steps: Array<{ id: BookingStep; label: string }> = [
  { id: "institution", label: "Institution" },
  { id: "session", label: "Academic session" },
  { id: "accommodation", label: "Browse homes" },
  { id: "property", label: "Choose home" },
  { id: "roomType", label: "Physical room" },
  { id: "review", label: "Review" },
];

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

function isBookingStep(value: string | undefined): value is BookingStep {
  return steps.some((step) => step.id === value);
}

function stepHref(
  step: BookingStep,
  params: {
    universityId?: string;
    sessionId?: string;
    propertyId?: string;
    roomTypeId?: string;
    physicalRoomId?: string;
  },
) {
  const query = new URLSearchParams({ step });

  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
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

function ProgressIndicator({
  current,
  sessionSelected,
}: {
  current: BookingStep;
  sessionSelected: boolean;
}) {
  const currentIndex = steps.findIndex((step) => step.id === current);

  return (
    <nav aria-label="Booking steps" className="mb-8 border-b border-[var(--border)] pb-4">
      <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step, index) => {
          const isCurrent = step.id === current;
          const isComplete =
            index < currentIndex &&
            (step.id !== "session" || sessionSelected);

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
              className="flex items-center gap-2.5"
            >
              <span
                className={[
                  "flex size-7 shrink-0 items-center justify-center border text-[10px] font-bold tabular-nums",
                  isCurrent
                    ? "border-[#102a56] bg-[#102a56] text-white"
                    : isComplete
                      ? "border-[#e8622c] bg-[#f1e9dc] text-[#102a56]"
                      : "border-slate-300 bg-white text-slate-500",
                ].join(" ")}
                aria-hidden="true"
              >
                {isComplete ? "✓" : String(index + 1).padStart(2, "0")}
              </span>
              <span
                className={[
                  "text-xs font-semibold leading-tight",
                  isCurrent || isComplete ? "text-[#102a56]" : "text-slate-500",
                ].join(" ")}
              >
                {step.label}
              </span>
              {isComplete ? <span className="sr-only">, complete</span> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function BookingFrame({
  step,
  title,
  description,
  children,
  sessionSelected = false,
}: {
  step: BookingStep;
  title: string;
  description: string;
  children: ReactNode;
  sessionSelected?: boolean;
}) {
  return (
    <main className="flex-1 bg-[var(--paper)]">
      <section className="bg-[#102a56] text-white">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:py-9 lg:px-8">
          <Link
            href="/explore"
            className="text-sm font-semibold text-white/75 underline decoration-[#e8622c] underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            ← Explore homes
          </Link>
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#f2a17d]">
                Plan your stay
              </p>
              <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-white sm:text-4xl">
                {title}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base">
                {description}
              </p>
            </div>
            <p className="border-l-2 border-[#e8622c] pl-4 text-sm leading-6 text-white/75">
              Select a verified physical room. Availability is checked against
              its occupancy units for your academic session.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
        <ProgressIndicator current={step} sessionSelected={sessionSelected} />
        {children}
      </div>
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
      className={`border-l-4 px-4 py-3 text-sm leading-6 ${toneClass}`}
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
          href="/account#profile"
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
  propertyId,
  roomTypeId,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  propertyId?: string;
  roomTypeId?: string;
}) {
  const sessionHref = stepHref("session", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId,
    roomTypeId,
  });

  return (
    <section
      aria-label="Your selections"
      className="mb-6 grid gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2"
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
          Academic session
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
            <Link
              href={sessionHref}
              className="text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
            >
              Change
            </Link>
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--muted)]">
              {sessionUnavailable
                ? "The selected session could not be confirmed."
                : "No session selected"}
            </p>
            <Link
              href={sessionHref}
              className="text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
            >
              Choose a session
            </Link>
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
      description="Start with your institution. We’ll use it to show the academic sessions and approved homes available for your campus."
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="max-w-2xl">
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
              <input type="hidden" name="step" value="session" />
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
                Choose from the institution directory. We do not create
                institutions or academic sessions from this page.
              </p>
              <button
                type="submit"
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue to academic session
              </button>
            </form>
          )}
        </div>

        <aside className="h-fit border-t-2 border-[var(--gold)] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            Before you begin
          </p>
          <ul className="mt-3 space-y-3 text-sm leading-6 text-[var(--forest)]">
            <li>Compare published room types and annual prices.</li>
            <li>Inspection is optional and does not reserve a room.</li>
            <li>No payment or booking is made during this review.</li>
          </ul>
        </aside>
      </div>
    </BookingFrame>
  );
}

function SessionStep({
  university,
  sessionOptions,
  selectedSession,
  property,
  selectedRoom,
  studentProfile,
  propertyId,
  roomTypeId,
  error,
}: {
  university: University;
  sessionOptions: Awaited<ReturnType<typeof getOpenAcademicSessionOptions>>;
  selectedSession: OpenAcademicSession | null;
  property: StudentProperty | null;
  selectedRoom: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
  propertyId: string;
  roomTypeId: string;
  error: string | null;
}) {
  const nextStep: BookingStep = propertyId ? "roomType" : "accommodation";
  const accommodationHref = stepHref("accommodation", {
    universityId: university.id,
    propertyId,
    roomTypeId,
  });
  const signInHref = `/login?next=${encodeURIComponent(
    stepHref("session", {
      universityId: university.id,
      propertyId,
      roomTypeId,
    }),
  )}`;

  return (
    <BookingFrame
      step="session"
      title="Choose your academic session"
      description={`Select an open session for ${university.name}. We only show sessions created and opened by De Crown Agency.`}
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="max-w-2xl">
          {property ? (
            <div className="mb-5">
              <SelectedPropertySummary
                property={property}
                room={selectedRoom}
                studentProfile={studentProfile}
                eyebrow="Your selected home"
              />
            </div>
          ) : null}
          {error ? (
            <div className="mb-5">
              <Notice tone="error">{error}</Notice>
            </div>
          ) : null}
          {sessionOptions.status === "available" &&
          sessionOptions.sessions.length > 0 ? (
            <form action="/book" method="get">
              <input type="hidden" name="step" value={nextStep} />
              <input
                type="hidden"
                name="universityId"
                value={university.id}
              />
              {propertyId ? (
                <input type="hidden" name="propertyId" value={propertyId} />
              ) : null}
              {roomTypeId ? (
                <input type="hidden" name="roomTypeId" value={roomTypeId} />
              ) : null}
              <label
                htmlFor="booking-session"
                className="mb-2 block text-sm font-bold text-[var(--forest)]"
              >
                Open sessions
              </label>
              <select
                id="booking-session"
                name="sessionId"
                required
                defaultValue={selectedSession?.id ?? ""}
                className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-sm text-[var(--forest)] outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
              >
                <option value="" disabled>
                  Select an academic session
                </option>
                {sessionOptions.sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.name} · {formatSessionDate(session.starts_on)} –{" "}
                    {formatSessionDate(session.ends_on)}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                The academic session sets the accommodation period. It does not
                create a booking or hold a room.
              </p>
              <button
                type="submit"
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                {nextStep === "roomType"
                  ? "Continue to physical rooms"
                  : "Continue to homes"}
              </button>
            </form>
          ) : null}

          {sessionOptions.status === "available" &&
          sessionOptions.sessions.length === 0 ? (
            <>
              <Notice tone="warning">
                No academic session is currently open for {university.name}.
                You can still compare homes, but a booking cannot proceed until
                the agency opens a session.
              </Notice>
              <Link
                href={accommodationHref}
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                Browse homes without a session
              </Link>
            </>
          ) : null}

          {sessionOptions.status === "migration_unavailable" ? (
            <>
              <Notice tone="warning">
                Academic session data is not available in this environment yet.
                No sessions are being assumed. You can review a home, but the
                booking and payment steps will remain unavailable.
              </Notice>
              <Link
                href={accommodationHref}
                className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
              >
                Browse homes without a session
              </Link>
            </>
          ) : null}

          {sessionOptions.status === "sign_in_required" ? (
            <>
              <Notice>
                Sign in with a student account to see academic sessions opened
                for your institution. You can browse homes without signing in.
              </Notice>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={signInHref}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                >
                  Sign in as a student
                </Link>
                <Link
                  href={accommodationHref}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--border)] bg-white px-6 py-3 text-sm font-semibold text-[var(--forest)] transition hover:border-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                >
                  Browse homes without a session
                </Link>
              </div>
            </>
          ) : null}

          {sessionOptions.status === "student_account_required" ? (
            <>
              <Notice>
                Open sessions are visible to student accounts. Sign in with a
                student account to select a session, or continue browsing homes.
              </Notice>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={signInHref}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                >
                  Use a student account
                </Link>
                <Link
                  href={accommodationHref}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--border)] bg-white px-6 py-3 text-sm font-semibold text-[var(--forest)] transition hover:border-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                >
                  Browse homes without a session
                </Link>
              </div>
            </>
          ) : null}

          <Link
            href={stepHref("institution", {
              universityId: university.id,
              propertyId,
              roomTypeId,
            })}
            className="mt-7 inline-flex text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
          >
            ← Change institution
          </Link>
        </div>

        <aside className="h-fit border-l-2 border-[var(--gold)] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            Session rules
          </p>
          <p className="mt-3 text-sm leading-6 text-[var(--forest)]">
            One full annual payment is required for a booking. Monthly or
            instalment plans are not offered.
          </p>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            Agreement signing is not a prerequisite. Students select the
            physical room they intend to book.
          </p>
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
      sessionSelected={Boolean(session)}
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
                        href={stepHref("property", {
                          universityId: university.id,
                          sessionId: session?.id,
                          propertyId: property.id,
                          roomTypeId: isSelected ? selectedRoom?.id : undefined,
                        })}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                      >
                        {isSelected
                          ? "Continue with this home"
                          : hasAvailableRoomType
                            ? "Choose this home"
                            : "View this home"}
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
    <div className="grid min-w-0 overflow-hidden border border-[var(--border)] bg-white sm:grid-cols-[minmax(12rem,0.8fr)_1.2fr]">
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
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: selectedRoom?.id,
  });
  const roomTypeHref = stepHref("roomType", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: selectedRoom?.id,
  });
  const nextHref = session
    ? roomTypeHref
    : stepHref("session", {
        universityId: university.id,
        propertyId: property.id,
        roomTypeId: selectedRoom?.id,
      });

  return (
    <BookingFrame
      step="property"
      sessionSelected={Boolean(session)}
      title="Choose your home"
      description="Confirm the published property you want to compare. You will choose a verified physical room for your academic session next."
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
            Physical room availability is checked for your selected session.
            No room-type summary is used to infer availability. Choosing a room
            does not create a hold or booking.
          </p>
        </div>
        <Link
          href={nextHref}
          className="inline-flex min-h-12 items-center justify-center bg-[#102a56] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
        >
          {session ? "Choose a physical room" : "Choose an academic session"}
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
}) {
  const propertyHref = stepHref("property", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: selectedPhysicalRoom?.room_type_id,
    physicalRoomId: selectedPhysicalRoom?.room_id,
  });
  const sessionHref = stepHref("session", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
  });

  if (!session) {
    return (
      <BookingFrame
        step="roomType"
        sessionSelected={false}
        title="Choose an academic session first"
        description="Room availability depends on the exact dates of your institution's academic session."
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
            Select an open academic session before viewing physical rooms.
            No room is held or booked during this step.
          </Notice>
          <Link
            href={sessionHref}
            className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
          >
            Choose an academic session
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
      sessionSelected={Boolean(session)}
      title="Choose a physical room"
      description="Choose the exact room you want. Shared-room bookings use one occupancy unit; private rooms have one unit."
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
          specific to this academic session.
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
        sessionId={session.id}
        rooms={availablePhysicalRooms}
        roomTypes={property.roomTypes}
        selectedRoomId={selectedPhysicalRoom?.room_id}
      />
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
  const backHref = stepHref("roomType", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: room.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const sessionHref = stepHref("session", {
    universityId: university.id,
    propertyId: property.id,
    roomTypeId: room.id,
  });
  const { requiredFees, optionalFees, total } =
    getAnnualAccommodationCost(room);
  const coverImage = property.images[0];
  const propertyDetailsParams = new URLSearchParams({
    roomTypeId: room.id,
    universityId: university.id,
    physicalRoomId: physicalRoom.room_id,
  });

  if (session) {
    propertyDetailsParams.set("sessionId", session.id);
  }

  const propertyDetailsHref = `/properties/${property.slug}?${propertyDetailsParams.toString()}`;
  const reviewHref = stepHref("review", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    physicalRoomId: physicalRoom.room_id,
  });
  const signInHref = `/login?next=${encodeURIComponent(reviewHref)}`;
  const signUpParams = new URLSearchParams({
    accountType: "student",
    next: reviewHref,
  });
  const signUpHref = `/signup?${signUpParams.toString()}`;

  return (
    <BookingFrame
      step="review"
      sessionSelected={Boolean(session)}
      title="Review your exact room selection"
      description="Check the institution, session, home, physical room and annual amount. Nothing is reserved or charged on this page."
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
              ← Change physical room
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
                Academic session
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
                    ? "No academic session could be confirmed. A real open session must be selected before booking can proceed."
                    : "Select an open academic session before booking can proceed. You can still review these prices."}
                </p>
                <Link
                  href={sessionHref}
                  className="mt-1 inline-flex font-semibold text-[var(--forest)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
                >
                  Choose an open session
                </Link>
              </Notice>
            </div>
          ) : null}

          <div className="mt-6 border-l-2 border-[#e8622c] pl-4">
            <p className="text-sm font-semibold text-[var(--forest)]">
              Annual payment, one transaction
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              When checkout becomes available, the full annual amount is paid
              in one transaction; monthly instalments are not offered. Payment
              checkout is not available yet. Inspection is optional, and
              agreement signing is not a prerequisite.
            </p>
          </div>

          <p className="mt-5 text-xs leading-5 text-[var(--muted)]">
            This exact-room selection is not a hold. Availability may change
            before checkout. This review does not create a booking or accept
            payment.
          </p>
        </div>

        <aside className="border-t-2 border-[#102a56] bg-white p-5 sm:p-6 lg:sticky lg:top-24">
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
          <div className="mt-3 border-t-2 border-[var(--forest)] pt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Required annual total
            </p>
            <p className="mt-1 font-serif text-3xl font-semibold tabular-nums text-[var(--forest)]">
              {currencyFormatter.format(total)}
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
  const requestedStep = isBookingStep(params.step)
    ? params.step
    : "institution";
  const [universities, propertyResult, account] = await Promise.all([
    getUniversities(),
    getPublishedProperties(params.sessionId),
    getCurrentAccount(),
  ]);
  if (propertyResult.status === "inventory_unavailable") {
    return <main className="flex-1"><InventoryUnavailable retryHref="/book" /></main>;
  }
  const properties = propertyResult.properties;
  const studentProfile: StudentBookingProfile = {
    isAuthenticated: Boolean(account.user),
    isStudent: account.profile?.role === "student",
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
    params.universityId ??
    propertyFromQuery?.universityId ??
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
  const selectedProperty = propertyMatchesUniversity
    ? propertyFromQuery
    : null;
  const initialSelectedRoom = selectedProperty?.roomTypes.find(
    (room) => room.id === params.roomTypeId && room.availableRooms > 0,
  ) ?? null;
  const selectedUniversity = university ?? null;
  const propertyId = selectedProperty?.id ?? "";
  const roomTypeId = initialSelectedRoom?.id ?? "";
  const universityError =
    params.universityId && !university
      ? "Choose an institution from the directory."
      : null;
  const invalidPreselection =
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

  const shouldLoadSessionOptions =
    requestedStep === "session" ||
    requestedStep === "review" ||
    Boolean(params.sessionId);
  const sessionOptions = shouldLoadSessionOptions
    ? await getOpenAcademicSessionOptions(selectedUniversity.id)
    : null;
  const selectedSession =
    sessionOptions?.status === "available"
      ? sessionOptions.sessions.find(
          (session) => session.id === params.sessionId,
        ) ?? null
      : null;
  const invalidSession =
    Boolean(params.sessionId) &&
    (!selectedSession || selectedSession.university_id !== selectedUniversity.id);
  const sessionUnavailable =
    Boolean(params.sessionId) &&
    (sessionOptions?.status !== "available" || invalidSession);
  const reviewSessionUnavailable =
    sessionOptions?.status !== "available" ||
    invalidSession ||
    (sessionOptions.status === "available" &&
      sessionOptions.sessions.length === 0);

  const needsPhysicalRoomInventory =
    requestedStep === "roomType" || requestedStep === "review";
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
        return <main className="flex-1"><InventoryUnavailable retryHref="/book" /></main>;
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

  if (requestedStep === "session") {
    return (
      <SessionStep
        university={selectedUniversity}
        sessionOptions={sessionOptions!}
        selectedSession={selectedSession}
        property={selectedProperty}
        selectedRoom={initialSelectedRoom}
        studentProfile={studentProfile}
        propertyId={propertyId}
        roomTypeId={roomTypeId}
        error={
          invalidSession
            ? "Choose an open session listed for this institution."
            : null
        }
      />
    );
  }

  const institutionProperties = properties.filter(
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
