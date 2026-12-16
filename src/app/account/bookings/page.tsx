import StudentAccountRoute from "@/components/account/StudentAccountRoute";

export default function StudentBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; next?: string }>;
}) {
  return <StudentAccountRoute section="bookings" searchParams={searchParams} />;
}
