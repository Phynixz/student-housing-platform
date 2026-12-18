import type { ReactNode } from "react";

interface SectionCardProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export default function SectionCard({
  title,
  description,
  action,
  children,
  className = "",
  bodyClassName = "p-5 sm:p-6",
}: SectionCardProps) {
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-card)] ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--portal-line)] px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="font-serif text-lg font-semibold tracking-tight text-[var(--portal-navy)]">
            {title}
          </h2>
          {description ? (
            <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
