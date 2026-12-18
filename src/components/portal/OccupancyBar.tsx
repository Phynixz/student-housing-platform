interface OccupancyBarProps {
  value: number;
  label?: string;
  detail?: string;
  size?: "sm" | "md";
}

export default function OccupancyBar({
  value,
  label,
  detail,
  size = "md",
}: OccupancyBarProps) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  const barColor =
    percent >= 75
      ? "bg-[var(--portal-green)]"
      : percent >= 30
        ? "bg-[var(--portal-navy)]"
        : "bg-[var(--portal-amber)]";

  return (
    <div>
      {label || detail ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
          {label ? (
            <span className="font-semibold text-[var(--portal-ink)]">
              {label}
            </span>
          ) : null}
          {detail ? (
            <span className="portal-tabular text-[var(--portal-muted)]">
              {detail}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="img"
        aria-label={`${percent}% occupied`}
        className={`overflow-hidden rounded-full bg-[var(--portal-sand)] ${
          size === "sm" ? "h-1.5" : "h-2"
        }`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${barColor}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
