"use client";

import { useEffect } from "react";
import Link from "next/link";

interface BookingErrorProps {
  error: Error & { digest?: string };
  retry: () => void;
}

export default function BookingError({ error, retry }: BookingErrorProps) {
  useEffect(() => {
    console.error("Student booking review failed to load.", {
      digest: error.digest,
    });
  }, [error.digest]);

  return (
    <main className="flex-1 bg-[var(--paper)] px-5 py-16">
      <section
        role="alert"
        className="mx-auto max-w-2xl border-l-4 border-red-600 bg-white px-6 py-7 shadow-sm sm:px-8"
      >
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-red-700">
          Plan your stay
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[var(--forest)]">
          Booking options could not load.
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          The institution, academic session or property listing service is
          temporarily unavailable. Try again, or return to approved homes. No
          booking or payment was created.
        </p>
        {error.digest ? (
          <p className="mt-4 text-xs text-[var(--muted)]">
            Error reference: <code>{error.digest}</code>
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={retry}
            className="min-h-11 rounded-xl bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
          >
            Retry
          </button>
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--forest)] transition hover:border-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
          >
            Explore homes
          </Link>
        </div>
      </section>
    </main>
  );
}
