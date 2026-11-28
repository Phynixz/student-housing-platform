import type { ReactNode } from "react";

export default function ReadOnlyNotice({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-sand)]/70 px-4 py-3.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-[var(--portal-navy)]">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M12 3 5 6v5c0 4.4 2.9 8.3 7 9.5 4.1-1.2 7-5.1 7-9.5V6l-7-3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      </span>
      <p className="text-xs leading-5 text-[var(--portal-muted)]">
        <span className="font-semibold text-[var(--portal-ink)]">
          Read-only monitoring.
        </span>{" "}
        {children ??
          "De Crown Agency manages applications, allocation, tenancies, rent collection, maintenance and inspections. You can review the records on this portal but cannot change them."}
      </p>
    </div>
  );
}
