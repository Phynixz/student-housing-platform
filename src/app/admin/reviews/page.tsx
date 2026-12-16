import { Suspense } from "react";

import AdminReviewContent from "@/components/admin/AdminReviewContent";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";

interface AdminReviewsPageProps {
  searchParams: Promise<{
    error?: string;
    feedbackSection?: string;
    message?: string;
    detailStatus?: string | string[];
    detailOffset?: string | string[];
    queue?: string;
    record?: string;
    propertyId?: string;
  }>;
}

export default function AdminReviewsPage({
  searchParams,
}: AdminReviewsPageProps) {
  return (
    <AdminWorkspaceNav current="reviews">
      <Suspense
        fallback={
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading admin review queues"
            className="admin-page"
          >
            <span className="sr-only">Loading admin review queues</span>
            <div className="ui-skeleton h-10 max-w-md rounded-lg" />
            <div className="ui-skeleton mt-5 h-10 rounded-lg" />
            <div className="ui-skeleton mt-5 h-56 rounded-lg" />
          </div>
        }
      >
        <AdminReviewContent searchParams={searchParams} />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
