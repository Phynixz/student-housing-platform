import { Suspense } from "react";
import AgencyDocuments from "@/components/AgencyDocuments";
import PageHeader from "@/components/portal/PageHeader";
import PortalLoading from "@/components/portal/PortalLoading";
export const metadata = { title: "Documents" };
export default function DocumentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Documents"
        title="Documents"
        description="Download agreements, inspection reports, monthly statements and receipts published for your account."
      />
      <Suspense fallback={<PortalLoading />}>
        <AgencyDocuments />
      </Suspense>
    </div>
  );
}
