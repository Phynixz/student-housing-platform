"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function CheckoutHoldTimer({ expiresAt }: { expiresAt: string }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    const expiry = Date.parse(expiresAt);
    if (!Number.isFinite(expiry)) return;
    const update = () => {
      const seconds = Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) { window.clearInterval(timer); router.refresh(); }
    };
    const timer = window.setInterval(update, 1000);
    update();
    return () => window.clearInterval(timer);
  }, [expiresAt, router]);
  const value = remaining === null ? "Checking…" : remaining === 0 ? "Checking availability…" : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
  return <div className="rounded-2xl bg-[#eaf3fa] px-4 py-3 text-sm text-[#153a60]"><span className="font-semibold">Room hold </span><span role="timer" className="font-mono font-bold tabular-nums">{value}</span><span className="ml-2 text-xs">Start payment before your hold expires.</span></div>;
}
