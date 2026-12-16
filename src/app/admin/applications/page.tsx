import AdminPageHeading from "@/components/admin/AdminPageHeading";
import Link from "next/link";
import { Suspense } from "react";

import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { requireAdmin } from "@/lib/data/admin";

async function AdminApplicationsContent() {
  await requireAdmin("/admin/applications");

  return (
    <div className="admin-page">
      <AdminPageHeading title="Student applications">
        Review enrollment and identity documents once the secure application service is connected.
      </AdminPageHeading>
      <section className="admin-card mt-6" aria-labelledby="application-queue-title">
        <div className="admin-card-title">
          <h2 id="application-queue-title">Application review queue</h2>
        </div>
        <div className="p-5">
          <p role="status" className="font-semibold text-amber-900">Review service unavailable</p>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">
            This workspace still needs secure application storage and document review before it can show student records.
          </p>
          <Link href="/admin" className="mt-5 inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 text-sm font-semibold hover:bg-[var(--cream)]">
            Return to overview
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function AdminApplicationsPage() {
  return (
    <AdminWorkspaceNav current="applications">
      <Suspense
        fallback={
          <div
            role="status"
            aria-label="Loading the application review queue"
            aria-busy="true"
            className="mx-auto max-w-6xl px-5 py-12 lg:px-8 lg:py-16"
          >
            <span className="sr-only">Loading the application review queue…</span>
            <div className="ui-skeleton h-10 max-w-2xl rounded-2xl" />
            <div className="ui-skeleton mt-8 h-64 rounded-2xl" />
          </div>
        }
      >
        <AdminApplicationsContent />
      </Suspense>
    </AdminWorkspaceNav>
  );
}
