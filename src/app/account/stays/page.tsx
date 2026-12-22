import StudentAccountRoute from "@/components/account/StudentAccountRoute";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; bookingId?: string }>;
}) {
  return <StudentAccountRoute section="stays" searchParams={searchParams} />;
}
