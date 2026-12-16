import StudentAccountRoute from "@/components/account/StudentAccountRoute";

interface AccountPageProps {
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
}

export default function AccountPage({ searchParams }: AccountPageProps) {
  return <StudentAccountRoute section="overview" searchParams={searchParams} />;
}
