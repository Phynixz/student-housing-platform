import type { ReactNode } from "react";

export default function AdminStatus({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "pending" | "positive" | "negative";
}) {
  return <span className="admin-status" data-tone={tone}>{children}</span>;
}
