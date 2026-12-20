"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function HoldMonitor() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return (
    <button type="button" className="admin-row-action" onClick={() => router.refresh()}>
      Refresh holds
    </button>
  );
}
