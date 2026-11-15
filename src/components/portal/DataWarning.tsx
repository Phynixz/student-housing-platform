interface DataWarningProps {
  warnings: string[];
}

export default function DataWarning({ warnings }: DataWarningProps) {
  if (warnings.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="rounded-2xl border border-[var(--portal-amber-soft)] bg-[var(--portal-amber-soft)] px-4 py-3 text-xs leading-5 text-[var(--portal-amber)]"
    >
      <span className="font-semibold">
        Some records could not be loaded right now:
      </span>{" "}
      {warnings.join(", ")}. The rest of this page is accurate; refresh to try
      again.
    </div>
  );
}
