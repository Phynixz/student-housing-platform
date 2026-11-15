"use client";

import { useEffect } from "react";

export default function LandlordPortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--portal-line)] bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--portal-red-soft)] text-[var(--portal-red)]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
            <path d="M10.3 3.9 2.6 17.1A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          </svg>
        </div>
        <h2 className="mt-4 font-serif text-2xl font-semibold text-[var(--portal-navy)]">
          This page could not load
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--portal-muted)]">
          Your records are safe. The portal could not reach the platform just
          now — try again, or contact support if it keeps happening.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)]"
          >
            Try again
          </button>
          <a
            href="/support"
            className="rounded-xl border border-[var(--portal-line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--portal-navy)] transition hover:bg-[var(--portal-paper)]"
          >
            Contact support
          </a>
        </div>
      </div>
    </div>
  );
}
