import Link from "next/link";
import { Suspense } from "react";

import BookingHoldStatus from "@/components/booking/BookingHoldStatus";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import { getCurrentAccount } from "@/lib/data/account";
import { getExactRoomBooking } from "@/lib/data/room-bookings";

async function StatusContent({ searchParams }: { searchParams: Promise<{ bookingId?: string }> }) {
  const { bookingId } = await searchParams;
  const account = await getCurrentAccount();
  if (!account.user) {
    return <p className="mx-auto max-w-3xl px-5 py-12">Sign in to view your booking. <Link className="underline" href={`/login?next=${encodeURIComponent(`/book/status?bookingId=${bookingId ?? ""}`)}`}>Sign in</Link></p>;
  }
  if (!bookingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
    return <p className="mx-auto max-w-3xl px-5 py-12">A valid booking reference is required.</p>;
  }
  const booking = await getExactRoomBooking(bookingId);
  if (!booking) {
    return <p className="mx-auto max-w-3xl px-5 py-12">This booking could not be found in your account.</p>;
  }
  return <BookingHoldStatus booking={booking} />;
}

export default function BookingStatusPage({ searchParams }: { searchParams: Promise<{ bookingId?: string }> }) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader />
      <main className="flex-1 bg-[var(--paper)]">
        <Suspense fallback={<p role="status" className="mx-auto max-w-3xl px-5 py-12">Loading booking status…</p>}>
          <StatusContent searchParams={searchParams} />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
