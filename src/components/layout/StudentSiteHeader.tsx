import Link from "next/link";
import { Suspense } from "react";

import StudentHeaderAccountControls, {
  StudentHeaderAccountFallback,
} from "@/components/layout/StudentHeaderAccountControls";

export default function StudentSiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-[#e2dccf] bg-[#f7f4ec]/95 text-[#102a56] backdrop-blur">
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8622c]"
        >
          <span className="flex size-9 items-center justify-center border border-[#102a56] bg-[#102a56] font-serif text-xs text-white">
            DC
          </span>
          <span className="leading-tight">
            <span className="block font-serif text-lg font-medium tracking-tight">
              De Crown
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Cottage
            </span>
          </span>
        </Link>
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 text-sm font-medium text-slate-600 lg:flex"
        >
          <Link href="/explore" className="transition-colors hover:text-[#102a56]">
            Explore homes
          </Link>
          <Link href="/#how-it-works" className="transition-colors hover:text-[#102a56]">
            How it works
          </Link>
          <Link href="/support" className="transition-colors hover:text-[#102a56]">
            Support
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <Suspense fallback={<StudentHeaderAccountFallback />}>
            <StudentHeaderAccountControls />
          </Suspense>
          <Link
            href="/explore"
            className="hidden min-h-10 items-center border border-[#102a56] bg-[#102a56] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] xl:inline-flex"
          >
            Find a room
          </Link>
        </div>
      </div>
    </header>
  );
}
