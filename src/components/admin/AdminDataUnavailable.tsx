import AdminPageHeading from "@/components/admin/AdminPageHeading";

export default function AdminDataUnavailable({ section }: { section: string }) {
  return (
    <div className="admin-page">
      <AdminPageHeading title={section}>Agency workspace</AdminPageHeading>
      <div role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
        <h2 className="font-bold">This section is temporarily unavailable</h2>
        <p className="mt-2">
          Please try again later. If the problem continues, contact the platform team.
        </p>
      </div>
    </div>
  );
}
