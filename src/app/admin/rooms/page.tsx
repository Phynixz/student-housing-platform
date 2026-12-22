import { Suspense } from "react";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import RoomDirectory from "@/components/rooms/RoomDirectory";

export const metadata = { title: "Rooms and occupancy" };

export default function Page({ searchParams }: PageProps<"/admin/rooms">) {
  return (
    <AdminWorkspaceNav current="rooms">
      <div className="admin-page">
        <AdminPageHeading title="Rooms and occupancy">
          Check room capacity and trace confirmed allocations across institutions.
        </AdminPageHeading>
        <Suspense fallback={<p role="status">Loading the room register…</p>}>
          <RoomDirectory searchParams={searchParams} />
        </Suspense>
      </div>
    </AdminWorkspaceNav>
  );
}
