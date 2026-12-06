import Link from "next/link";

export default function InventoryUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <section className="bg-[var(--paper)] px-5 py-14">
      <div role="status" className="mx-auto max-w-7xl rounded-2xl border border-[var(--border)] bg-white p-6">
        <h2 className="text-2xl font-bold text-[var(--forest)]">
          Room availability is temporarily unavailable.
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          We cannot check verified physical-room inventory right now. No availability
          or room holds can be confirmed. Please try again later.
        </p>
        <Link href={retryHref} className="mt-4 inline-flex font-semibold text-[var(--emerald)] underline">
          Try again
        </Link>
      </div>
    </section>
  );
}
