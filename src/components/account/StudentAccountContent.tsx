import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  cancelStudentInspection,
  rescheduleStudentInspection,
} from "@/app/account/inspection-actions";
import { updateStudentProfile } from "@/app/account/profile-actions";
import { signOut } from "@/app/auth/actions";
import StudentAccountOverview from "@/components/account/StudentAccountOverview";
import StudentBookingList from "@/components/account/StudentBookingList";
import StudentPaymentAttempts from "@/components/account/StudentPaymentAttempts";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import type { getCurrentAccount } from "@/lib/data/account";
import {
  getStudentPayments,
  type AccommodationPayment,
} from "@/lib/data/accommodation-payments";
import { getStudentDashboardData } from "@/lib/data/student-dashboard";
import { getStudentSupportRequests } from "@/lib/data/student-support";
import { getStudentExactRoomBookings } from "@/lib/data/room-bookings";
import { getStudentCheckouts } from "@/lib/data/exact-room-checkouts";
import { getUniversities } from "@/lib/data/universities";
import { propertyImagePublicUrl } from "@/lib/property-images";
import SavedHomesCompareContent from "@/components/account/SavedHomesCompareContent";
import { safeNextPath } from "@/lib/supabase/auth-shared";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

function statusLabel(value: string) {
  return value.replaceAll("_", " ");
}

export type StudentAccountSection =
  | "overview"
  | "bookings"
  | "application"
  | "payments"
  | "compare"
  | "inspections"
  | "profile";

interface StudentAccountContentProps {
  user: NonNullable<
    Awaited<ReturnType<typeof getCurrentAccount>>["user"]
  >;
  profile: Awaited<ReturnType<typeof getCurrentAccount>>["profile"];
  section: StudentAccountSection;
  searchParams?: Promise<StudentAccountSearchParams>;
}

interface StudentAccountSearchParams {
  error?: string;
  message?: string;
  next?: string;
}

function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const accountSections: Array<{
  href: string;
  label: string;
  id: StudentAccountSection;
}> = [
  { href: "/account", label: "Overview", id: "overview" },
  { href: "/account/bookings", label: "Bookings", id: "bookings" },
  { href: "/account/compare", label: "Saved homes", id: "compare" },
  { href: "/account/inspections", label: "Inspections", id: "inspections" },
  { href: "/account/payments", label: "Payments", id: "payments" },
  { href: "/account/profile", label: "Profile & support", id: "profile" },
  { href: "/account/application", label: "Application", id: "application" },
];

export default async function StudentAccountContent({
  user,
  profile,
  section,
  searchParams,
}: StudentAccountContentProps) {
  const searchParamsPromise: Promise<StudentAccountSearchParams> =
    searchParams ?? Promise.resolve({});
  const query = await searchParamsPromise;

  if (profile?.role === "admin") {
    redirect("/admin/reviews");
  }

  if (profile?.role === "provider") {
    redirect("/list-property");
  }

  const [{ savedHomes, inspections }, universities, paymentResult, bookings, support, checkouts] =
    await Promise.all([
      section === "overview" || section === "compare" || section === "inspections"
        ? getStudentDashboardData()
        : { savedHomes: [], inspections: [] },
      section === "profile" || section === "application" ? getUniversities() : [],
      (section === "payments" || section === "inspections"
        ? getStudentPayments()
        : Promise.resolve([]))
        .then((payments) => ({ status: "available" as const, payments }))
        .catch((error: unknown) => {
          console.error("Historical student payments could not be loaded.", {
            code: error instanceof Error ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown" : "unknown",
          });
          return { status: "unavailable" as const, payments: [] as AccommodationPayment[] };
        }),
      section === "overview" || section === "bookings" || section === "payments"
        ? getStudentExactRoomBookings()
        : { status: "available" as const, bookings: [] },
      section === "overview"
        ? getStudentSupportRequests(user.id).catch(() => ({ status: "unavailable" as const }))
        : undefined,
      section === "payments" ? getStudentCheckouts() : { status: "available" as const, checkouts: [] },
    ]);
  const payments = paymentResult.payments;
  const displayName =
    profile?.full_name?.trim() || user.user_metadata?.full_name?.trim() || "Student";
  const bookingReturnHref =
    query.next?.startsWith("/book?") &&
    safeNextPath(query.next) === query.next
      ? query.next
      : null;
  const profileReturnTo = bookingReturnHref
    ? `/account/profile?next=${encodeURIComponent(bookingReturnHref)}`
    : "/account/profile";
  const accountInitials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "DC";

  const paymentsByInspection = new Map<string, AccommodationPayment[]>();

  for (const payment of payments) {
    const existing = paymentsByInspection.get(payment.inspection_request_id) ?? [];
    existing.push(payment);
    paymentsByInspection.set(payment.inspection_request_id, existing);
  }

  const currentSection = accountSections.find((item) => item.id === section)!;

  return (
    <div className="tenant-workspace min-h-screen">
      <a className="skip-to-content" href="#student-content">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[var(--midnight)] text-white min-[1200px]:flex">
        <div className="border-b border-white/20 px-5 pb-5 pt-6">
          <Link href="/account" className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-md bg-[#f2c572] text-xs font-black tracking-wide text-[#102a56]">
              DC
            </span>
            <span className="min-w-0">
              <span className="block truncate font-serif text-base font-semibold">
                De Crown Cottage
              </span>
              <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.16em] text-white/75">
                Tenant portal
              </span>
            </span>
          </Link>
          <div className="mt-5 flex items-center gap-3 rounded-lg border border-white/20 bg-white/10 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-xs font-bold text-[#102a56]">
              {accountInitials}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">
                {displayName}
              </span>
              <span className="block truncate text-[11px] text-white/75">
                {user.email}
              </span>
            </span>
          </div>
        </div>

        <nav
          aria-label="Student dashboard sections"
          className="portal-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {accountSections.map(({ href, label, id }) => (
            <Link
              key={id}
              href={href}
              aria-current={section === id ? "page" : undefined}
              className={`block rounded-md border-l-2 px-3 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] ${
                section === id
                  ? "border-[#f2c572] bg-white text-[#102a56]"
                  : "border-transparent text-white/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-white/20 p-4">
          <div className="flex items-center gap-2">
            <Link
              href="/explore"
              className="flex-1 rounded-md border border-white/35 px-3 py-2.5 text-center text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore
            </Link>
            <form action={signOut} className="flex-1">
              <button
                type="submit"
                className="w-full rounded-md border border-white/35 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="min-[1200px]:pl-64">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-[#dce3ec] bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <details className="relative min-[1200px]:hidden">
              <summary className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-md border border-[#e2dccf] bg-white text-[#102a56] [&::-webkit-details-marker]:hidden">
                <span className="sr-only">Open student dashboard navigation</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="size-5"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </summary>
              <nav
                aria-label="Student dashboard sections"
                className="navigation-popover absolute left-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-[#e2dccf] bg-white p-2 shadow-lg"
              >
                {accountSections.map(({ href, label, id }) => (
                  <Link
                    key={id}
                    href={href}
                    aria-current={section === id ? "page" : undefined}
                    className={`block px-3 py-3 text-sm font-medium hover:bg-[#f1e9dc]/70 ${
                      section === id
                        ? "bg-[#f1e9dc]/70 text-[#102a56]"
                        : "text-[#102a56]"
                    }`}
                  >
                    {label}
                  </Link>
                ))}
                <Link
                  href="/explore"
                  className="block px-3 py-3 text-sm font-medium text-[#102a56] hover:bg-[#f1e9dc]/70"
                >
                  Explore homes
                </Link>
                <form action={signOut} className="border-t border-[#e2dccf] pt-2">
                  <button
                    type="submit"
                    className="w-full px-3 py-3 text-left text-sm font-semibold text-[#102a56] hover:bg-[#f1e9dc]/70"
                  >
                    Sign out
                  </button>
                </form>
              </nav>
            </details>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#102a56]">
                Tenant portal
              </p>
              <p className="truncate text-xs text-[#5c6a7d]">{displayName}</p>
            </div>
          </div>
          <Link
            href="/explore"
            className="inline-flex min-h-11 shrink-0 items-center rounded-md bg-[var(--dark-blue)] px-3 sm:px-4 text-sm font-semibold text-white transition hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
          >
            Explore homes
          </Link>
        </header>
        <nav aria-label="Main student sections" className="grid grid-cols-2 border-b border-[var(--border)] bg-white px-2 min-[360px]:grid-cols-4 min-[1200px]:hidden">
          {accountSections.slice(0, 4).map(({ href, label, id }) => (
            <Link
              key={id}
              href={href}
              aria-current={id === section ? "page" : undefined}
              className="flex min-h-11 items-center justify-center border-b-2 border-transparent px-2 text-center text-xs font-semibold text-[var(--ink)] hover:bg-[var(--paper)] focus-visible:outline-2 focus-visible:outline-[var(--ink)] aria-[current=page]:border-[#e8622c] aria-[current=page]:bg-[var(--paper)] sm:text-sm"
            >
              {label}
            </Link>
          ))}
        </nav>

        <main id="student-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 xl:px-10 xl:py-10">
          <div className="min-w-0">
      {section === "overview" ? (
        <StudentAccountOverview
          name={displayName.split(/\s+/)[0]}
          savedHomes={savedHomes}
          inspections={inspections}
          result={bookings}
          support={support}
        />
      ) : (
        <div className="rounded-xl border border-[var(--dc-line)] bg-[var(--dc-mist)] px-5 py-5 sm:px-7">
          <h1 className="dc-display text-4xl text-[var(--ink)] sm:text-5xl">
            {currentSection.label}
          </h1>
        </div>
      )}

      {query.message ? (
        <div
          role="status"
          className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {query.message}
        </div>
      ) : null}
      {query.error ? (
        <div
          role="alert"
          className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {query.error}
        </div>
      ) : null}

      {section === "overview" || section === "bookings" ? (
        <StudentBookingList result={bookings} preview={section === "overview"} />
      ) : null}

      {section === "profile" ? (
      <section
        id="profile"
        className="mt-8 scroll-mt-24 border-y border-[var(--border)] bg-white/70 px-5 py-7 sm:px-8"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--emerald)]">
            Your details
          </p>
          <h2 className="mt-2 text-2xl font-bold text-[var(--forest)]">
            Student profile
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Keep your contact details and university up to date. Your email
            address is managed through your sign-in account.
          </p>
        </div>

        {bookingReturnHref ? (
          <Link
            href={bookingReturnHref}
            className="mt-5 inline-flex text-sm font-semibold text-[var(--forest)] underline decoration-[#e8622c] underline-offset-4"
          >
            ← Return to your selected room
          </Link>
        ) : null}

        <form
          action={updateStudentProfile}
          className="mt-6 grid gap-4 md:grid-cols-2"
        >
          <input type="hidden" name="returnTo" value={profileReturnTo} />
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              Full name
            </span>
            <input
              required
              minLength={2}
              maxLength={100}
              name="fullName"
              autoComplete="name"
              defaultValue={profile?.full_name ?? displayName}
              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              Email address
            </span>
            <input
              type="email"
              value={user.email ?? ""}
              readOnly
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--cream)] px-4 py-3 text-[var(--muted)]"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              Phone number
            </span>
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              maxLength={24}
              defaultValue={profile?.phone ?? ""}
              placeholder="+234 800 000 0000"
              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--forest)]">
              University
            </span>
            <select
              name="universityId"
              defaultValue={profile?.university_id ?? ""}
              className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
            >
              <option value="">Choose later</option>
              {universities.map((university) => (
                <option key={university.id} value={university.id}>
                  {university.name}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-2">
            <ActionSubmitButton
              pendingText="Saving profile…"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--emerald)]"
            >
              Save profile
            </ActionSubmitButton>
          </div>
        </form>
        <p className="mt-5 text-sm text-[var(--muted)]">
          Need help with your account?{" "}
          <Link
            href="/support"
            className="font-semibold text-[var(--forest)] underline underline-offset-4"
          >
            Contact support
          </Link>
          .
        </p>
      </section>
      ) : null}

      {section === "application" ? (
        <section className="mt-8 space-y-6">
          <div
            role="status"
            className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950"
          >
            <p className="font-bold">Applications are currently unavailable</p>
            <p className="mt-1">You can still check room availability and create a room hold.</p>
            <Link href="/book" className="mt-3 inline-flex min-h-11 items-center rounded-md bg-[var(--ink)] px-4 font-semibold text-white hover:bg-[var(--emerald)]">
              Start a booking
            </Link>
          </div>

          <section className="border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
            <h3 className="text-lg font-bold text-[var(--forest)]">
              Matched student profile
            </h3>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Student
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--forest)]">
                  {displayName}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Email
                </dt>
                <dd className="mt-1 break-all text-sm font-semibold text-[var(--forest)]">
                  {user.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Phone
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--forest)]">
                  {profile?.phone || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                  Institution
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[var(--forest)]">
                  {universities.find(
                    (university) => university.id === profile?.university_id,
                  )?.name ?? "Not selected"}
                </dd>
              </div>
            </dl>
            <Link
              href="/account/profile"
              className="mt-5 inline-flex min-h-10 items-center border border-[var(--border)] px-4 text-sm font-semibold text-[var(--forest)] hover:bg-[var(--cream)]"
            >
              Update profile details
            </Link>
          </section>

        </section>
      ) : null}

      {section === "compare" || section === "inspections" ? (
      <div className="mt-8">
        {section === "compare" ? (
        <section id="saved-homes" className="scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-[var(--forest)]">Saved homes</h2>
            <div className="flex flex-wrap gap-3">
              {savedHomes.length >= 2 ? (
                <Link
                  href="#compare-homes"
                  className="text-sm font-bold text-[var(--forest)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
                >
                  Compare saved
                </Link>
              ) : null}
              <Link href="/explore" className="text-sm font-bold text-[var(--emerald)]">
                Browse homes
              </Link>
            </div>
          </div>

          {savedHomes.length === 0 ? (
            <p className="mt-5 text-sm leading-6 text-[var(--muted)]">
              You have not saved any properties yet. Browse the marketplace and
              save the homes you want to compare.
            </p>
          ) : (
            <div className="mt-5 grid gap-4">
              {savedHomes.map((item) => {
                const property = item.properties;
                const room = property?.room_types[0];
                const cover = property?.property_images
                  .slice()
                  .sort((a, b) => a.sort_order - b.sort_order)[0];

                if (!property) {
                  return (
                    <div
                      key={item.property_id}
                      className="rounded-2xl border border-[var(--border)] p-4"
                    >
                      <p className="font-bold text-[var(--forest)]">
                        Saved property
                      </p>
                    </div>
                  );
                }

                return (
                  <article
                    key={item.property_id}
                    className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--paper)]"
                  >
                    <div className="grid sm:grid-cols-[150px_1fr]">
                      <div className="relative min-h-36 bg-[var(--forest)]">
                        {cover ? (
                          <Image
                            src={propertyImagePublicUrl(cover.storage_path)}
                            alt={cover.alt_text || `${property.name} accommodation`}
                            fill
                            sizes="150px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <div className="flex h-full min-h-36 items-center justify-center px-4 text-center text-xs font-semibold text-white/70">
                            Photo not available
                          </div>
                        )}
                      </div>

                      <div className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <Link
                              href={`/properties/${property.slug}`}
                              className="text-lg font-bold text-[var(--forest)]"
                            >
                              {property.name}
                            </Link>
                            <p className="mt-1 text-sm text-[var(--muted)]">
                              {property.area}
                              {property.universities?.name
                                ? ` · ${property.universities.name}`
                                : ""}
                            </p>
                          </div>

                          {property.verification_status === "verified" ? (
                            <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                              Verified
                            </span>
                          ) : null}
                        </div>

                        {room ? (
                          <>
                            <p className="mt-3 text-xl font-bold text-[var(--forest)]">
                              {currencyFormatter.format(Number(room.annual_rent))}
                              <span className="ml-1 text-xs font-medium text-[var(--muted)]">
                                / year
                              </span>
                            </p>

                            <div className="mt-3 flex flex-wrap gap-2 text-xs">
                              <span className="rounded-full bg-white px-3 py-1.5 font-semibold text-[var(--forest)]">
                                {room.name}
                              </span>
                              <span className="bg-white px-3 py-1.5 font-medium text-[var(--muted)]">
                                View the property to check room capacity
                              </span>
                            </div>
                          </>
                        ) : null}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                          <Link
                            href={`/properties/${property.slug}`}
                            className="inline-flex text-sm font-bold text-[var(--emerald)] underline underline-offset-4"
                          >
                            Review this home
                          </Link>
                          <SavePropertyButton
                            propertyId={item.property_id}
                            propertySlug={property.slug}
                            propertyName={property.name}
                            initiallySaved
                            variant="light"
                          />
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        ) : null}

        {section === "inspections" ? (
        <section id="inspections" className="scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
          <h2 className="text-xl font-bold text-[var(--forest)]">
            Inspection activity
          </h2>

          {inspections.length === 0 ? (
            <p className="mt-5 text-sm leading-6 text-[var(--muted)]">
              You have no inspection requests yet. Open a published property
              and request an inspection when you are ready to visit it.
            </p>
          ) : (
            <div className="mt-5 divide-y divide-[var(--border)]">
              {inspections.map((item) => {
                const inspectionPayments =
                  paymentsByInspection.get(item.id) ?? [];
                const paidPayment = inspectionPayments.find(
                  (payment) => payment.status === "paid",
                );
                const latestPayment = inspectionPayments[0];

                return (
                  <div key={item.id} className="py-4 first:pt-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        {item.properties ? (
                          <Link
                            href={`/properties/${item.properties.slug}`}
                            className="font-bold text-[var(--forest)]"
                          >
                            {item.properties.name}
                          </Link>
                        ) : (
                          <p className="font-bold text-[var(--forest)]">
                            Property inspection
                          </p>
                        )}
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          Preferred date:{" "}
                          {new Date(item.preferred_date).toLocaleDateString(
                            "en-NG",
                          )}
                        </p>
                        {item.room_types?.name ? (
                          <p className="mt-1 text-sm text-[var(--muted)]">
                            Room type: {item.room_types.name}
                          </p>
                        ) : null}
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          Planning to stay:{" "}
                          {item.occupant_group_size === "4+"
                            ? "4+ people"
                            : `${item.occupant_group_size} ${item.occupant_group_size === "1" ? "person" : "people"}`}
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          {item.status === "requested"
                            ? "Waiting for the provider to respond."
                            : item.status === "confirmed"
                              ? "The provider confirmed this inspection."
                              : item.status === "completed"
                                ? "This inspection has been marked complete."
                                : item.status === "declined"
                                  ? "The provider declined this inspection request."
                                  : "This inspection request was cancelled."}
                        </p>
                      </div>
                      <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
                        {statusLabel(item.status)}
                      </span>
                    </div>

                    {item.status === "completed" ? (
                      <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                        <p className="text-sm font-bold text-[var(--forest)]">
                          Inspection completed
                        </p>

                        {paidPayment ? (
                          <>
                            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                              Your payment of{" "}
                              {currencyFormatter.format(
                                paidPayment.amount_kobo / 100,
                              )}{" "}
                              was verified
                              {paidPayment.paid_at
                                ? ` on ${new Date(
                                    paidPayment.paid_at,
                                  ).toLocaleDateString("en-NG")}`
                                : ""}
                              . This historical payment does not confirm an exact-room allocation.
                            </p>
                            <p className="mt-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[var(--forest)]">
                              Reference: {paidPayment.reference}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                              An inspection does not reserve a room. Select an
                              exact physical room to continue your booking.
                            </p>
                            <Link href="/book" className="mt-3 inline-flex text-sm font-bold text-[var(--emerald)] underline">
                              Select a physical room
                            </Link>
                            {latestPayment ? (
                              <p className="mt-2 text-xs capitalize text-[var(--muted)]">
                                Historical payment attempt:{" "}
                                {statusLabel(latestPayment.status)}
                                {latestPayment.status === "pending" ? " · Contact support to resolve this payment." : ""}
                              </p>
                            ) : null}
                          </>
                        )}
                      </div>
                    ) : null}

                    {item.status === "requested" ||
                    item.status === "confirmed" ? (
                      <div className="mt-4 rounded-2xl bg-[var(--cream)] p-4">
                        <details>
                          <summary className="cursor-pointer text-sm font-bold text-[var(--forest)]">
                            Change inspection details
                          </summary>

                          <form
                            action={rescheduleStudentInspection}
                            className="mt-4 grid gap-3 sm:grid-cols-[1fr_0.75fr_auto]"
                          >
                            <input
                              type="hidden"
                              name="requestId"
                              value={item.id}
                            />

                            <label>
                              <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                                New preferred date
                              </span>
                              <input
                                required
                                min={lagosToday()}
                                type="date"
                                name="preferredDate"
                                defaultValue={item.preferred_date}
                                className="w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 text-sm"
                              />
                            </label>

                            <label>
                              <span className="mb-1 block text-xs font-semibold text-[var(--muted)]">
                                People staying
                              </span>
                              <select
                                required
                                name="occupantGroupSize"
                                defaultValue={item.occupant_group_size}
                                className="w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 text-sm"
                              >
                                <option value="1">1 person</option>
                                <option value="2">2 people</option>
                                <option value="3">3 people</option>
                                <option value="4+">4+ people</option>
                              </select>
                            </label>

                            <button className="self-end rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-bold text-white">
                              Reschedule
                            </button>
                          </form>

                          {item.status === "confirmed" ? (
                            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
                              Changing a confirmed date sends the request back
                              to requested so the provider can confirm the new
                              date.
                            </p>
                          ) : null}
                        </details>

                        <form
                          action={cancelStudentInspection}
                          className="mt-4 border-t border-[var(--border)] pt-4"
                        >
                          <input
                            type="hidden"
                            name="requestId"
                            value={item.id}
                          />
                          <button className="text-sm font-semibold text-red-700 underline underline-offset-4">
                            Cancel inspection request
                          </button>
                        </form>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
        ) : null}
      </div>
      ) : null}

      {section === "compare" ? (
        <SavedHomesCompareContent savedHomes={savedHomes} />
      ) : null}

      {section === "payments" ? (
      <section id="payments" className="mt-8 scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
        <h2 className="text-xl font-bold text-[var(--forest)]">
          Payments and receipts
        </h2>

        {paymentResult.status === "unavailable" ? (
          <p role="status" className="mt-5 text-sm leading-6 text-[var(--muted)]">
            Historical payments are temporarily unavailable. Try again later.
          </p>
        ) : payments.length === 0 ? (
          <p className="mt-5 text-sm leading-6 text-[var(--muted)]">
            No historical inspection-linked payments are recorded.
          </p>
        ) : (
          <div className="mt-5 divide-y divide-[var(--border)]">
            {payments.map((payment) => (
              <div key={payment.id} className="py-4 first:pt-0">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-[var(--forest)]">
                      {payment.properties?.name ?? "Accommodation payment"}
                    </p>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      {currencyFormatter.format(payment.amount_kobo / 100)}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Reference: {payment.reference}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {payment.paid_at
                        ? `Paid ${new Date(payment.paid_at).toLocaleDateString(
                            "en-NG",
                          )}`
                        : `Started ${new Date(
                            payment.created_at,
                          ).toLocaleDateString("en-NG")}`}
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
                    {statusLabel(payment.status)}
                  </span>
                </div>

                {payment.status === "pending" && payment.checkout_url ? (
                  <a
                    href={payment.checkout_url}
                    className="mt-3 inline-flex rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-bold text-[var(--forest)]"
                  >
                    Resume payment
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
      ) : null}

      {section === "payments" ? <StudentPaymentAttempts result={bookings} checkouts={checkouts} /> : null}

          </div>
        </main>
      </div>
    </div>
  );
}
