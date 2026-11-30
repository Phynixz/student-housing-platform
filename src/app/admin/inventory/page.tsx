import { Suspense } from "react";

import AdminInventoryContent from "@/components/admin/AdminInventoryContent";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";

interface AdminInventoryPageProps {
  searchParams: Promise<{
    propertyId?: string;
    roomTypeId?: string;
    message?: string;
    error?: string;
  }>;
}

export default function AdminInventoryPage({
  searchParams,
}: AdminInventoryPageProps) {
  return (
    <>
      <AdminWorkspaceNav current="inventory" />
      <main className="min-h-[70vh] bg-[var(--paper)]">
        <Suspense
          fallback={
            <div
              role="status"
              aria-label="Loading academic sessions and rooms"
              aria-busy="true"
              className="mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-14"
            >
              <span className="sr-only">
                Loading academic sessions and rooms…
              </span>
              <div className="ui-skeleton h-3 w-36 rounded" />
              <div className="ui-skeleton mt-4 h-9 max-w-lg rounded" />
              <div className="ui-skeleton mt-8 h-64 rounded-xl" />
              <div className="ui-skeleton mt-8 h-80 rounded-xl" />
            </div>
          }
        >
          <AdminInventoryContent searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
