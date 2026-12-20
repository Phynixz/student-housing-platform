import StudentAccountRoute from "@/components/account/StudentAccountRoute";
export default function StudentApplicationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  return <StudentAccountRoute section="application" searchParams={searchParams} />;
}
