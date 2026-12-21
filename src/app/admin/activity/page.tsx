import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { Centre } from "@/components/admin/Activity";
import type { Params } from "@/lib/data/activity";
export default function Audit({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <AdminWorkspaceNav current="activity">
      <Centre searchParams={searchParams} />
    </AdminWorkspaceNav>
  );
}
