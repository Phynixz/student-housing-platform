import type { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  emphasis?: "default" | "positive" | "muted";
}

const EMPHASIS: Record<NonNullable<StatCardProps["emphasis"]>, string> = {
  default: "text-[var(--portal-navy)]",
  positive: "text-[var(--portal-green)]",
  muted: "text-[var(--portal-ink)]",
};

export default function StatCard({
  label,
  value,
  detail,
  emphasis = "default",
}: StatCardProps) {
  return (
    <div className="portal-card-hover rounded-2xl border border-[var(--portal-line)] bg-[var(--portal-card)] p-5">
      <p className="font-mono text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[var(--portal-muted)]">
        {label}
      </p>
      <p
        className={`portal-tabular mt-3 font-serif text-[1.85rem] font-semibold leading-none tracking-tight ${EMPHASIS[emphasis]}`}
      >
        {value}
      </p>
      {detail ? (
        <p className="mt-2.5 text-xs leading-5 text-[var(--portal-muted)]">
          {detail}
        </p>
      ) : null}
    </div>
  );
}
