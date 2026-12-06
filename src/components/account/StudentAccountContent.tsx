import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import {
  cancelStudentInspection,
  rescheduleStudentInspection,
} from "@/app/account/inspection-actions";
import { updateStudentProfile } from "@/app/account/profile-actions";
import StudentBookingList from "@/components/account/StudentBookingList";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import SavePropertyButton from "@/components/property/SavePropertyButton";
import { getCurrentAccount } from "@/lib/data/account";
import {
  getStudentPayments,
  type AccommodationPayment,
} from "@/lib/data/accommodation-payments";
import { getStudentDashboardData } from "@/lib/data/student-dashboard";
import { getStudentExactRoomBookings } from "@/lib/data/room-bookings";
import { getUniversities } from "@/lib/data/universities";
import { propertyImagePublicUrl } from "@/lib/property-images";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

function statusLabel(value: string) {
  return value.replaceAll("_", " ");
}

interface StudentAccountContentProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
}

function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function StudentAccountContent({
  searchParams,
}: StudentAccountContentProps) {
  const [{ user, profile }, query] = await Promise.all([
    getCurrentAccount(),
    searchParams,
  ]);

  if (!user) {
    redirect("/login?next=/account");
  }

  if (profile?.role === "admin") {
    redirect("/admin/reviews");
  }

  if (profile?.role === "provider") {
    redirect("/list-property");
  }

  const [{ savedHomes, inspections }, universities, paymentResult, bookings] =
    await Promise.all([
      getStudentDashboardData(),
      getUniversities(),
      getStudentPayments()
        .then((payments) => ({ status: "available" as const, payments }))
        .catch((error: unknown) => {
          console.error("Historical student payments could not be loaded.", {
            code: error instanceof Error ? error.message.match(/"code"\s*:\s*"([^"]+)"/)?.[1] ?? "unknown" : "unknown",
          });
          return { status: "unavailable" as const, payments: [] as AccommodationPayment[] };
        }),
      getStudentExactRoomBookings(),
    ]);
  const payments = paymentResult.payments;
  const displayName =
    profile?.full_name ?? user.user_metadata?.full_name ?? "Student";

  const paymentsByInspection = new Map<string, AccommodationPayment[]>();

  for (const payment of payments) {
    const existing = paymentsByInspection.get(payment.inspection_request_id) ?? [];
    existing.push(payment);
    paymentsByInspection.set(payment.inspection_request_id, existing);
  }

  const paidPayments = payments.filter((payment) => payment.status === "paid");

  return (
    <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-7 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:px-8 lg:py-10">
      <aside className="border-t-2 border-[#102a56] bg-[#f1e9dc]/70 p-4 lg:sticky lg:top-24">
        <div className="border-b border-[#e2dccf] px-2 pb-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Student account</p>
          <p className="mt-1 break-words text-sm font-semibold text-[#102a56]">{displayName}</p>
          <p className="break-all text-xs text-slate-500">{user.email}</p>
        </div>
        <nav aria-label="Student dashboard sections" className="mt-4 flex flex-wrap gap-1 lg:flex-col">
          {[
            ["#overview", "Overview"],
            ["#bookings", "Room bookings"],
            ["#payments", "Payments"],
            ["#profile", "Profile"],
            ["#saved-homes", "Saved homes"],
            ["#inspections", "Inspections"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="border-l-2 border-transparent px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:border-[#e8622c] hover:bg-white/70 hover:text-[#102a56] focus-visible:outline-2 focus-visible:outline-[#e8622c]">{label}</a>
          ))}
          <Link href="/support" className="border-l-2 border-transparent px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:border-[#e8622c] hover:bg-white/70 hover:text-[#102a56]">Support</Link>
        </nav>
      </aside>
      <div className="min-w-0">
      <div id="overview" className="scroll-mt-24 border-b-2 border-[#102a56] bg-white/70 px-5 py-6 sm:px-8 sm:py-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">
          Student portal
        </p>
        <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-[#102a56] sm:text-4xl">
          Welcome, {displayName}.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">
          Keep your saved homes, inspection activity and exact-room bookings in
          one place. An inspection is optional and does not reserve a room.
        </p>
        <Link
          href="/explore"
          className="mt-6 inline-flex rounded-full bg-[#102a56] px-5 py-3 text-sm font-medium text-white"
        >
          Explore accommodation
        </Link>
      </div>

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

      <div className="mt-7 grid gap-x-6 gap-y-5 border-y border-[#e2dccf] py-5 sm:grid-cols-2 lg:grid-cols-4">
        <section className="border-t-2 border-[#102a56] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--forest)]">Saved homes</p>
          <p className="mt-2 font-serif text-2xl text-[var(--forest)]">
            {savedHomes.length}
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Properties you want to compare or revisit.
          </p>
        </section>

        <section className="border-t-2 border-[#102a56] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--forest)]">
            Inspection requests
          </p>
          <p className="mt-2 font-serif text-2xl text-[var(--forest)]">
            {inspections.length}
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Requests and their latest status.
          </p>
        </section>

        <section className="border-t-2 border-[#102a56] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--forest)]">
            Active inspections
          </p>
          <p className="mt-2 font-serif text-2xl text-[var(--forest)]">
            {
              inspections.filter(
                (inspection) =>
                  inspection.status === "requested" ||
                  inspection.status === "confirmed",
              ).length
            }
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Visits awaiting a response or scheduled with a provider.
          </p>
        </section>

        <section className="border-t-2 border-[#102a56] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--forest)]">
            Historical verified payments
          </p>
          <p className="mt-2 font-serif text-2xl text-[var(--forest)]">
            {paymentResult.status === "available" ? paidPayments.length : "Unavailable"}
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Historical inspection payments do not confirm a physical-room allocation.
          </p>
        </section>
      </div>

      <StudentBookingList result={bookings} />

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

        <form
          action={updateStudentProfile}
          className="mt-6 grid gap-4 md:grid-cols-2"
        >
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
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section id="saved-homes" className="scroll-mt-24 border-y border-[var(--border)] bg-white/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-[var(--forest)]">Saved homes</h2>
            <div className="flex flex-wrap gap-3">
              {savedHomes.length >= 2 ? (
                <Link
                  href="/account/compare"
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
                                Choose a session to check room capacity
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
      </div>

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
            No historical payments are shown. Exact-room booking payments are
            not available yet.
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

      </div>
    </div>
  );
}
