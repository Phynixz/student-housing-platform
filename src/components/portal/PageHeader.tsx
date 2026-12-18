import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-[var(--portal-line)] pb-6">
      <div className="min-w-0 flex-[1_1_22rem]">
        {eyebrow ? (
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[var(--orange-ink)]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1.5 font-serif text-3xl font-semibold leading-tight tracking-tight text-[var(--portal-navy)] sm:text-[2.25rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--portal-muted)]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
