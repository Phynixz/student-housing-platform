import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: ReactNode;
  action?: ReactNode;
  footnote?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
}

function DefaultIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </svg>
  );
}

export default function EmptyState({
  title,
  description,
  action,
  footnote,
  icon,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center rounded-2xl border border-dashed border-[var(--portal-line-strong)] bg-[var(--portal-card)] text-center ${
        compact ? "px-5 py-8" : "px-6 py-12 sm:px-10"
      }`}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--portal-sand)] text-[var(--portal-navy)]">
        {icon ?? <DefaultIcon />}
      </div>
      <h3 className="mt-4 font-serif text-xl font-semibold tracking-tight text-[var(--portal-navy)]">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-[var(--portal-muted)]">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
      {footnote ? (
        <p className="mt-4 max-w-md text-xs leading-5 text-[var(--portal-muted)]">
          {footnote}
        </p>
      ) : null}
    </div>
  );
}
