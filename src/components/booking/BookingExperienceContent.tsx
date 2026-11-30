import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import PropertyCard from "@/components/property/PropertyCard";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import {
  getOpenAcademicSessionOptions,
  type OpenAcademicSession,
} from "@/lib/data/academic-session-options";
import { getCurrentAccount } from "@/lib/data/account";
import { getPublishedProperties } from "@/lib/data/public-properties";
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
}

interface BookingExperienceContentProps {
  searchParams: Promise<BookingSearchParams>;
}

interface StudentBookingProfile {
  isStudent: boolean;
  universityId: string | null;
  universityName: string | null;
}

const steps: Array<{ id: BookingStep; label: string }> = [
  { id: "institution", label: "Institution" },
  { id: "session", label: "Academic session" },
  { id: "accommodation", label: "Browse homes" },
  { id: "property", label: "Choose home" },
  { id: "roomType", label: "Room type" },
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
    <nav aria-label="Booking steps" className="mb-8">
      <ol className="grid grid-cols-3 border-y border-[var(--border)] sm:grid-cols-6">
        {steps.map((step, index) => {
          const isCurrent = step.id === current;
          const isComplete =
            index < currentIndex &&
            (step.id !== "session" || sessionSelected);

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? "step" : undefined}
              className={[
                "flex min-h-12 items-center justify-center border-b-2 px-1 py-2 text-center text-[10px] font-semibold leading-tight sm:min-h-14 sm:px-2 sm:text-xs lg:text-sm",
                isCurrent
                  ? "border-[var(--gold)] text-[var(--forest)]"
                  : isComplete
                    ? "border-[var(--emerald)] text-[var(--emerald)]"
                    : "border-transparent text-[var(--muted)]",
              ].join(" ")}
            >
              <span className="mr-1 hidden tabular-nums lg:inline">
                {String(index + 1).padStart(2, "0")}
              </span>
              {step.label}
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
      <section className="border-b border-[var(--border)] bg-[var(--cream)]">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-8 lg:px-8 lg:pb-10">
          <Link
            href="/explore"
            className="text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--emerald)]"
          >
            ← Explore homes
          </Link>
          <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--emerald)]">
                Plan your stay
              </p>
              <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-[var(--forest)] sm:text-5xl">
                {title}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)] sm:text-base">
                {description}
              </p>
            </div>
            <p className="border-l-2 border-[var(--gold)] pl-4 text-sm leading-6 text-[var(--muted)]">
              Choose a room type, not a physical room. De Crown Agency handles
              all final room allocation.
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8 lg:py-10">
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
  const nextStep: BookingStep =
    propertyId && roomTypeId
      ? "review"
      : propertyId
        ? "roomType"
        : "accommodation";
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
                {nextStep === "review"
                  ? "Continue to booking review"
                  : nextStep === "roomType"
                    ? "Continue to room types"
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
            Agreement signing is not a prerequisite. Agency staff assign a
            physical room only after payment verification.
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
            : "Choose a room type to continue."}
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
  const roomTypeCount = property.roomTypes.filter(
    (room) => room.availableRooms > 0,
  ).length;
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

  return (
    <BookingFrame
      step="property"
      sessionSelected={Boolean(session)}
      title="Choose your home"
      description="Confirm the published property you want to compare. You will choose a room type separately; no physical room is selected here."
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

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="border-l-2 border-[var(--gold)] pl-4">
          <p className="text-sm font-semibold text-[var(--forest)]">
            Choose a room type next
          </p>
          <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
            Room types and prices are taken from this published listing.
            Availability shown is not a reservation or confirmed capacity.
          </p>
        </div>
        {roomTypeCount > 0 ? (
          <Link
            href={roomTypeHref}
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
          >
            {roomTypeCount === 1
              ? "Choose a room type"
              : `Choose from ${roomTypeCount} room types`}
          </Link>
        ) : (
          <Notice tone="warning">
            No room type is currently listed as available for this home. You
            can view its details or choose another home.
          </Notice>
        )}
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
  selectedRoom,
  studentProfile,
  invalidRoomSelection,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  property: StudentProperty;
  selectedRoom: StudentPropertyRoomType | null;
  studentProfile: StudentBookingProfile;
  invalidRoomSelection: boolean;
}) {
  const availableRoomTypes = property.roomTypes.filter(
    (room) => room.availableRooms > 0,
  );
  const propertyHref = stepHref("property", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: selectedRoom?.id,
  });

  return (
    <BookingFrame
      step="roomType"
      sessionSelected={Boolean(session)}
      title="Choose a room type"
      description="Compare the listed occupancy and full annual price. Students choose a room type—not an individual physical room."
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
        eyebrow="Your chosen home"
      />

      <div className="mb-5 mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-6 text-[var(--muted)]">
          All prices are for one full academic year. Required fees are included
          in the total; optional fees are shown separately.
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
            That room type is no longer listed as available. Choose a current
            room type below.
          </Notice>
        </div>
      ) : null}

      {availableRoomTypes.length === 0 ? (
        <Notice tone="warning">
          No room type is currently listed as available for this home. Return
          to the home list to compare other published options.
        </Notice>
      ) : (
        <form action="/book" method="get">
          <input
            type="hidden"
            name="step"
            value={session ? "review" : "session"}
          />
          <input
            type="hidden"
            name="universityId"
            value={university.id}
          />
          <input type="hidden" name="propertyId" value={property.id} />
          {session ? (
            <input type="hidden" name="sessionId" value={session.id} />
          ) : null}

          <fieldset>
            <legend className="mb-3 text-sm font-bold text-[var(--forest)]">
              Available room types
            </legend>
            <div className="grid gap-3 lg:grid-cols-2">
              {availableRoomTypes.map((room) => {
                const { requiredFees, optionalFees, total } =
                  getAnnualAccommodationCost(room);

                return (
                  <label
                    key={room.id}
                    className="group flex cursor-pointer gap-3 border border-[var(--border)] bg-white p-4 transition hover:border-[var(--emerald)] has-[:checked]:border-[var(--emerald)] has-[:checked]:bg-[var(--cream)]/50 sm:p-5"
                  >
                    <input
                      type="radio"
                      name="roomTypeId"
                      value={room.id}
                      required
                      defaultChecked={selectedRoom?.id === room.id}
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--emerald)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-start justify-between gap-2">
                        <span className="font-semibold capitalize text-[var(--forest)]">
                          {room.name}
                        </span>
                        <span className="text-xs font-medium text-[var(--muted)]">
                          {room.availableRooms} listed{" "}
                          {room.availableRooms === 1 ? "room" : "rooms"}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                        {room.capacity} occupant
                        {room.capacity === 1 ? "" : "s"} per room
                      </span>
                      <span className="mt-4 block border-t border-[var(--border)] pt-3">
                        <span className="flex justify-between gap-3 text-xs text-[var(--muted)]">
                          <span>Annual rent</span>
                          <span className="tabular-nums text-[var(--forest)]">
                            {currencyFormatter.format(room.annualRent)}
                          </span>
                        </span>
                        {requiredFees.map((fee, index) => (
                          <span
                            key={`${fee.label}-${fee.amount}-${index}`}
                            className="mt-2 flex justify-between gap-3 text-xs text-[var(--muted)]"
                          >
                            <span>{fee.label} · required</span>
                            <span className="tabular-nums text-[var(--forest)]">
                              {currencyFormatter.format(fee.amount)}
                            </span>
                          </span>
                        ))}
                        <span className="mt-3 flex justify-between gap-3 border-t border-[var(--border)] pt-3 text-sm font-bold text-[var(--forest)]">
                          <span>Required annual total</span>
                          <span className="tabular-nums">
                            {currencyFormatter.format(total)}
                          </span>
                        </span>
                      </span>
                      {optionalFees.length > 0 ? (
                        <span className="mt-2 block text-xs leading-5 text-[var(--muted)]">
                          Optional fees are excluded; see the full breakdown in
                          the review.
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <button
            type="submit"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] sm:w-auto"
          >
            {session ? "Review annual cost" : "Choose academic session"}
          </button>
        </form>
      )}
    </BookingFrame>
  );
}

function ReviewStep({
  university,
  session,
  sessionUnavailable,
  property,
  room,
  studentProfile,
  missingSession,
}: {
  university: University;
  session: OpenAcademicSession | null;
  sessionUnavailable: boolean;
  property: StudentProperty;
  room: StudentPropertyRoomType;
  studentProfile: StudentBookingProfile;
  missingSession: boolean;
}) {
  const backHref = stepHref("roomType", {
    universityId: university.id,
    sessionId: session?.id,
    propertyId: property.id,
    roomTypeId: room.id,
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
  });

  if (session) {
    propertyDetailsParams.set("sessionId", session.id);
  }

  const propertyDetailsHref = `/properties/${property.slug}?${propertyDetailsParams.toString()}`;

  return (
    <BookingFrame
      step="review"
      sessionSelected={Boolean(session)}
      title="Review your intended booking"
      description="Check the institution, session, home, room type and annual amount. Nothing is reserved or charged on this page."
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
              ← Change room type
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
                  Physical room assignment is handled by De Crown Agency after
                  payment verification.
                </span>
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

          <div className="mt-6 border-l-2 border-[var(--gold)] pl-4">
            <p className="text-sm font-semibold text-[var(--forest)]">
              Annual payment, one transaction
            </p>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              The full annual amount is payable in one transaction. Monthly
              payments and instalments are not offered. Inspection is optional;
              agreement signing is not a prerequisite.
            </p>
          </div>

          <p className="mt-5 text-xs leading-5 text-[var(--muted)]">
            Listing availability is not a room hold. This review does not
            create a booking, accept payment, or confirm accommodation.
          </p>
        </div>

        <aside className="border border-[var(--border)] border-t-4 border-t-[var(--gold)] bg-white p-5 sm:p-6 lg:sticky lg:top-6">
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
          <button
            type="button"
            disabled
            className="mt-5 min-h-12 w-full cursor-not-allowed rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-semibold text-white opacity-55"
          >
            Payment is not connected yet
          </button>
          <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
            No booking record or payment will be created from this review.
          </p>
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
  const [universities, properties, account] = await Promise.all([
    getUniversities(),
    getPublishedProperties(),
    getCurrentAccount(),
  ]);
  const studentProfile: StudentBookingProfile = {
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
  const selectedRoom = selectedProperty?.roomTypes.find(
    (room) => room.id === params.roomTypeId && room.availableRooms > 0,
  ) ?? null;
  const selectedUniversity = university ?? null;
  const propertyId = selectedProperty?.id ?? "";
  const roomTypeId = selectedRoom?.id ?? "";
  const universityError =
    params.universityId && !university
      ? "Choose an institution from the directory."
      : null;
  const invalidPreselection =
    Boolean(params.propertyId) &&
    (!selectedProperty || (Boolean(params.roomTypeId) && !selectedRoom));

  if (requestedStep === "institution" || !selectedUniversity) {
    return (
      <>
        <UniversityStep
          universities={universities}
          selectedUniversity={selectedUniversity}
          property={selectedProperty}
          selectedRoom={selectedRoom}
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

  if (requestedStep === "session") {
    return (
      <SessionStep
        university={selectedUniversity}
        sessionOptions={sessionOptions!}
        selectedSession={selectedSession}
        property={selectedProperty}
        selectedRoom={selectedRoom}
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
        selectedRoom={selectedRoom}
        studentProfile={studentProfile}
        invalidRoomSelection={Boolean(params.roomTypeId) && !selectedRoom}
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

  if (!selectedRoom) {
    return (
      <RoomTypeStep
        university={selectedUniversity}
        session={selectedSession}
        sessionUnavailable={reviewSessionUnavailable}
        property={selectedProperty}
        selectedRoom={null}
        studentProfile={studentProfile}
        invalidRoomSelection={Boolean(params.roomTypeId)}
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
      studentProfile={studentProfile}
      missingSession={!selectedSession}
    />
  );
}
