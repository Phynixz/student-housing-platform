import Link from "next/link";
import { Suspense } from "react";

import StudentHeaderAccountControls, {
  StudentHeaderAccountFallback,
} from "@/components/layout/StudentHeaderAccountControls";
import StudentPrimaryNavigation, {
  StudentPrimaryNavigationFallback,
} from "@/components/layout/StudentPrimaryNavigation";
import { PropertyComparisonTray } from "@/components/property/PropertyComparisonControls";

export default function StudentSiteHeader({ showComparisonTray = true }: { showComparisonTray?: boolean }) {
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[#e2dccf] bg-[#f7f4ec]/95 text-[#102a56] backdrop-blur">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-10">
          <Link
            href="/"
            className="min-w-0 rounded-sm font-serif text-lg font-semibold leading-tight tracking-tight text-[#102a56] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8622c] sm:shrink-0 sm:text-xl"
          >
            De Crown Cottage
          </Link>
          <Suspense fallback={<StudentPrimaryNavigationFallback />}>
            <StudentPrimaryNavigation />
          </Suspense>
          <div>
            <Suspense fallback={<StudentHeaderAccountFallback />}>
              <StudentHeaderAccountControls />
            </Suspense>
          </div>
        </div>
      </header>
      {showComparisonTray ? <PropertyComparisonTray /> : null}
    </>
  );
}
