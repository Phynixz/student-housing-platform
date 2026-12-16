import AdminPageHeading from "@/components/admin/AdminPageHeading";

export default function AdminDataUnavailable({ section }: { section: string }) {
  return (
    <div className="admin-page">
      <AdminPageHeading title={section}>Agency data connection</AdminPageHeading>
      <div role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
        <h2 className="font-bold">Connect the admin workspace</h2>
        <p className="mt-2">
          Configure <code className="rounded bg-amber-100 px-1.5 py-0.5">SUPABASE_SECRET_KEY</code>{" "}
          for the app’s Supabase project in the server environment, then redeploy to load this workspace.
        </p>
      </div>
    </div>
  );
}
