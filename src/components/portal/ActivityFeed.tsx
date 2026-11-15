import type { ActivityEvent, ActivityKind } from "@/lib/data/landlord-portal";
import { formatDateTime } from "@/lib/format";
import type { PortalTone } from "@/lib/portal-status";

const TONE: Record<PortalTone, { icon: string; dot: string }> = {
  neutral: {
    icon: "bg-[var(--portal-sand)] text-[var(--portal-navy)]",
    dot: "bg-[var(--portal-muted)]",
  },
  positive: {
    icon: "bg-[var(--portal-green-soft)] text-[var(--portal-green)]",
    dot: "bg-[var(--portal-green)]",
  },
  warning: {
    icon: "bg-[var(--portal-amber-soft)] text-[var(--portal-amber)]",
    dot: "bg-[var(--portal-amber)]",
  },
  danger: {
    icon: "bg-[var(--portal-red-soft)] text-[var(--portal-red)]",
    dot: "bg-[var(--portal-red)]",
  },
  info: {
    icon: "bg-[var(--portal-blue-soft)] text-[var(--portal-blue)]",
    dot: "bg-[var(--portal-blue)]",
  },
};

function KindIcon({ kind }: { kind: ActivityKind }) {
  const common = {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-4 w-4",
  };

  if (kind === "payment") {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 12h.01M18 12h.01" />
      </svg>
    );
  }

  if (kind === "listing") {
    return (
      <svg {...common}>
        <path d="M12 3 5 6v5c0 4.4 2.9 8.3 7 9.5 4.1-1.2 7-5.1 7-9.5V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }

  if (kind === "assignment") {
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
        <path d="M16 8h5M18.5 5.5v5" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </svg>
  );
}

interface ActivityFeedProps {
  events: ActivityEvent[];
  showProperty?: boolean;
  emptyLabel?: string;
}

export default function ActivityFeed({
  events,
  showProperty = true,
  emptyLabel = "No agency activity has been recorded yet.",
}: ActivityFeedProps) {
  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--portal-line-strong)] px-4 py-8 text-center text-sm text-[var(--portal-muted)]">
        {emptyLabel}
      </p>
    );
  }

  return (
    <ol className="divide-y divide-[var(--portal-line)]">
      {events.map((event) => {
        const tone = TONE[event.tone];

        return (
          <li key={event.id} className="flex gap-3.5 py-3.5 first:pt-0 last:pb-0">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone.icon}`}
            >
              <KindIcon kind={event.kind} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-semibold text-[var(--portal-ink)]">
                  {event.title}
                </p>
                <time
                  dateTime={event.occurredAt}
                  className="portal-tabular text-[0.68rem] font-medium text-[var(--portal-muted)]"
                >
                  {formatDateTime(event.occurredAt)}
                </time>
              </div>
              <p className="mt-0.5 text-xs leading-5 text-[var(--portal-muted)]">
                {event.detail}
              </p>
              {showProperty ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--portal-muted)]">
                  <span
                    aria-hidden="true"
                    className={`h-1 w-1 rounded-full ${tone.dot}`}
                  />
                  {event.propertyName}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
