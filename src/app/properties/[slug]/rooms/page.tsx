import { Suspense } from "react";
import PropertyDetailsContent, { type PropertyDetailsContentProps } from "@/components/property/PropertyDetailsContent";
import StudentSiteHeader from "@/components/layout/StudentSiteHeader";
import StudentSiteFooter from "@/components/layout/StudentSiteFooter";

export const metadata = { title: "Select a room" };

export default function RoomsPage({ params, searchParams }: Pick<PropertyDetailsContentProps, "params" | "searchParams">) {
  return (
    <div className="student-experience flex min-h-full flex-1 flex-col">
      <StudentSiteHeader showComparisonTray={false} />
      <main className="flex-1">
        <Suspense fallback={<p className="dc-wrap py-8" role="status">Checking available rooms…</p>}>
          <PropertyDetailsContent params={params} searchParams={searchParams} roomsOnly />
        </Suspense>
      </main>
      <StudentSiteFooter />
    </div>
  );
}
