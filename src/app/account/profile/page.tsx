import StudentAccountRoute from "@/components/account/StudentAccountRoute";

interface StudentProfilePageProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
    next?: string;
  }>;
}

export default function StudentProfilePage({
  searchParams,
}: StudentProfilePageProps) {
  return (
    <StudentAccountRoute section="profile" searchParams={searchParams} />
  );
}
