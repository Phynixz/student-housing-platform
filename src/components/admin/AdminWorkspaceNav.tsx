import { Suspense, type ReactNode } from "react";
import { requireAdmin } from "@/lib/data/admin";
import AdminNavigation, { type Section } from "./AdminNavigation";

type Props = { current: Section; children: ReactNode };

async function StaffNavigation({ current, children }: Props) {
  const staff = await requireAdmin(current === "overview" ? "/admin" : "/admin/" + current);
  return (
    <AdminNavigation current={current} role={staff.role}>
      {children}
    </AdminNavigation>
  );
}

export default function AdminWorkspaceNav(props: Props) {
  return (
    <Suspense
      fallback={
        <p className="p-8" role="status">
          Loading workspace...
        </p>
      }
    >
      <StaffNavigation {...props} />
    </Suspense>
  );
}
