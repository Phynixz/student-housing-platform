import Link from "next/link";

import type { getStudentExactRoomBookings } from "@/lib/data/room-bookings";
import type { getStudentDashboardData } from "@/lib/data/student-dashboard";
import type { getStudentSupportRequests } from "@/lib/data/student-support";

interface StudentAccountOverviewProps {
  name: string;
  savedHomes: Awaited<ReturnType<typeof getStudentDashboardData>>["savedHomes"];
  inspections: Awaited<ReturnType<typeof getStudentDashboardData>>["inspections"];
  result: Awaited<ReturnType<typeof getStudentExactRoomBookings>>;
  support?: Awaited<ReturnType<typeof getStudentSupportRequests>>;
}

const openStatuses = new Set(["held", "payment_pending", "reconciliation_required", "paid_awaiting_allocation"]);

const bookingState: Record<string, string> = {
  held: "Temporary hold",
  payment_pending: "Payment pending",
  reconciliation_required: "Under review",
  paid_awaiting_allocation: "Awaiting room confirmation",
  expired: "Hold expired",
  cancelled: "Cancelled",
  payment_failed: "Payment failed",
};

const inspectionDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" });
const lagosDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Africa/Lagos",
});

export default function StudentAccountOverview({ name, savedHomes, inspections, result, support }: StudentAccountOverviewProps) {
  const bookings = result.status === "available" ? result.bookings : [];
  const open = bookings.find((booking) => openStatuses.has(booking.status));
  const today = lagosDate.format(new Date());
  const confirmed = bookings.find((booking) =>
    booking.status === "allocated" && booking.allocation_id && booking.session_ends_on > today,
  );
  const booking = confirmed ?? open ?? bookings[0];
  const upcoming = inspections
    .filter(({ status }) => status === "confirmed" || status === "requested")
    .sort((a, b) => a.preferred_date.localeCompare(b.preferred_date));
  const visit = upcoming[0];
  const latestTicket = support?.status === "available" ? support.requests[0] : undefined;
  const status = booking?.status === "allocated" && booking.allocation_id
    ? "Room confirmed"
    : bookingState[booking?.status ?? ""] ?? "Check booking status";

  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[var(--emerald)]">My accommodation</p>
          <h1 className="mt-1 break-words font-serif text-4xl font-medium tracking-tight text-[var(--ink)] sm:text-5xl">Welcome, {name}</h1>
        </div>
        <Link href="/explore" className="hidden min-h-11 items-center text-sm font-bold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4 sm:inline-flex">Browse residences <span aria-hidden="true" className="ml-2">→</span></Link>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <section aria-labelledby="student-next-action" className="overflow-hidden rounded-xl border border-[#cfdbeb] bg-white">
          <div className="border-b-4 border-[#f2c572] bg-[#102a56] px-5 py-6 text-white sm:px-7 sm:py-7">
            <p className="text-xs font-semibold text-[#f2c572]">
              {booking ? booking === confirmed ? "Confirmed accommodation" : booking === open ? "Booking in progress" : "Latest booking" : "Room search"}
            </p>
            <h2 id="student-next-action" className="mt-2 break-words font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              {booking?.property_name ?? (savedHomes.length ? "Revisit your shortlist" : "Find a room near campus")}
            </h2>
            <p className="mt-2 break-words text-sm leading-6 text-white/85">
              {booking ? `Room ${booking.room_code} · ${booking.room_type_name}` : "Compare residences and check availability for your academic session."}
            </p>
          </div>
          <div className="px-5 py-5 sm:px-7">
            {booking ? (
              <dl className="grid grid-cols-2 gap-4 pb-4 text-sm">
                <div><dt className="text-[var(--muted)]">Academic session</dt><dd className="mt-1 break-words font-semibold text-[var(--ink)]">{booking.session_name}</dd></div>
                <div><dt className="text-[var(--muted)]">Status</dt><dd className="mt-1 font-semibold text-[var(--ink)]">{status}</dd></div>
              </dl>
            ) : null}
            <Link
              href={booking ? `/book/status?bookingId=${encodeURIComponent(booking.booking_id)}` : savedHomes.length ? "/account/compare" : "/explore"}
              className="inline-flex min-h-11 items-center gap-3 rounded-lg bg-[var(--ink)] px-4 text-sm font-bold text-white hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              {booking ? "View booking status" : savedHomes.length ? "View saved homes" : "Explore homes"} <span aria-hidden="true">→</span>
            </Link>
            {confirmed && open ? (
              <Link href={`/book/status?bookingId=${encodeURIComponent(open.booking_id)}`} className="ml-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--ink)] underline underline-offset-4">View current room hold</Link>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="student-activity-title" className="rounded-xl border border-[var(--border)] bg-white p-5 sm:p-6">
          <h2 id="student-activity-title" className="font-serif text-2xl text-[var(--ink)]">Your activity</h2>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            <li className="py-3">
              <Link href="/account/inspections" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm text-[var(--ink)] hover:underline">
                <span className="min-w-0"><strong className="block">Inspections</strong><span className="mt-1 block break-words text-xs leading-5 text-[var(--muted)]">{visit ? `${visit.properties?.name ?? "Residence"} · ${inspectionDate.format(new Date(visit.preferred_date + "T00:00:00Z"))} · ${visit.status === "confirmed" ? "Confirmed" : "Requested"}` : "No open inspection requests"}</span></span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="py-3">
              <Link href="/account/compare" className="flex items-center justify-between gap-2 text-sm text-[var(--ink)] hover:underline">
                <span><strong className="block">Saved homes</strong><span className="mt-1 block text-xs text-[var(--muted)]">{savedHomes.length ? `${savedHomes.length} saved` : "Build a shortlist to compare"}</span></span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="pt-3">
              <Link href="/support" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm text-[var(--ink)] hover:underline">
                <span className="min-w-0"><strong className="block">Support</strong><span className="mt-1 block break-words text-xs leading-5 text-[var(--muted)]">{latestTicket ? `${latestTicket.subject} · ${latestTicket.status.replaceAll("_", " ")}` : "Get help with your stay or account"}</span></span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
