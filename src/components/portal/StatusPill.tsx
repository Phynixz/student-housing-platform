import type { PortalTone } from "@/lib/portal-status";

const TONE_CLASS: Record<PortalTone, string> = {
  neutral:
    "border-[var(--portal-line-strong)] bg-white text-[var(--portal-muted)]",
  positive:
    "border-transparent bg-[var(--portal-green-soft)] text-[var(--portal-green)]",
  warning:
    "border-transparent bg-[var(--portal-amber-soft)] text-[var(--portal-amber)]",
  danger:
    "border-transparent bg-[var(--portal-red-soft)] text-[var(--portal-red)]",
  info: "border-transparent bg-[var(--portal-blue-soft)] text-[var(--portal-blue)]",
};

const DOT_CLASS: Record<PortalTone, string> = {
  neutral: "bg-[var(--portal-muted)]",
  positive: "bg-[var(--portal-green)]",
  warning: "bg-[var(--portal-amber)]",
  danger: "bg-[var(--portal-red)]",
  info: "bg-[var(--portal-blue)]",
};

interface StatusPillProps {
  label: string;
  tone?: PortalTone;
  dot?: boolean;
  className?: string;
}

export default function StatusPill({
  label,
  tone = "neutral",
  dot = true,
  className = "",
}: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none ${TONE_CLASS[tone]} ${className}`}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[tone]}`}
        />
      ) : null}
      {label}
    </span>
  );
}
