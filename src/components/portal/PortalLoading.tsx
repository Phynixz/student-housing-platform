import type { ReactNode } from "react";

export default function PortalLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading portal"
      className="space-y-6"
    >
      <span className="sr-only">Loading portal…</span>
      <div className="space-y-3 border-b border-[var(--portal-line)] pb-6">
        <div className="portal-skeleton h-3 w-24 rounded-full" />
        <div className="portal-skeleton h-8 w-72 max-w-full rounded-xl" />
        <div className="portal-skeleton h-3 w-full max-w-lg rounded-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="portal-skeleton h-28 rounded-2xl border border-[var(--portal-line)]"
          />
        ))}
      </div>
      <div className="portal-skeleton h-64 rounded-2xl border border-[var(--portal-line)]" />
      <div className="portal-skeleton h-48 rounded-2xl border border-[var(--portal-line)]" />
    </div>
  );
}

export function PortalSectionSkeleton({ children }: { children?: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="portal-skeleton h-24 rounded-2xl border border-[var(--portal-line)]" />
      {children}
    </div>
  );
}
