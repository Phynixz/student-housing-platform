"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

export default function RefreshReviewStatus() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function refreshOnReturn() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => document.removeEventListener("visibilitychange", refreshOnReturn);
  }, [router]);

  return (
    <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
      className="min-h-10 rounded-lg border border-[var(--portal-line)] bg-white px-3 text-sm font-semibold text-[var(--portal-navy)] hover:bg-[var(--portal-paper)] disabled:opacity-60">
      {pending ? "Checking for updates…" : "Refresh status"}
    </button>
  );
}
