import Link from "next/link";

import CurrentYear from "@/components/layout/CurrentYear";

interface StudentSiteFooterProps {
  variant?: "default" | "landing";
}

export default function StudentSiteFooter({
  variant = "default",
}: StudentSiteFooterProps) {
  const markClass =
    variant === "landing"
      ? "bg-white text-[#102a56]"
      : "bg-[#e8622c] text-[var(--midnight)]";
  const linkClass =
    "text-sm text-white/80 transition-colors hover:text-[#ffba96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

  return (
    <footer className="mt-12 border-t border-white/10 bg-[var(--midnight)] text-[#f7f4ec]">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_repeat(2,minmax(0,1fr))] lg:px-8">
        <div className="col-span-2 space-y-3 lg:col-span-1">
          <Link href="/" className="flex w-fit items-center gap-3">
            <span
              className={`grid size-9 place-items-center rounded-sm text-xs font-black tracking-wide ${markClass}`}
            >
              DC
            </span>
            <span className="font-serif text-lg font-semibold tracking-tight text-white">
              De Crown Cottage
            </span>
          </Link>
          <p className="max-w-xs text-sm leading-6 text-white/65">
            Browse published student residences and review room details before
            you decide.
          </p>
        </div>

        <nav aria-label="For students" className="space-y-3">
          <h2 className="text-xs font-semibold tracking-wide text-white/55">
            For students
          </h2>
          <ul className="space-y-2.5">
            <li><Link href="/explore" className={linkClass}>Explore homes</Link></li>
            <li><Link href="/book" className={linkClass}>Book a room</Link></li>
            <li><Link href="/login?next=%2Faccount" className={linkClass}>Student sign in</Link></li>
            <li><Link href="/signup?accountType=student&next=%2Faccount" className={linkClass}>Create a student account</Link></li>
          </ul>
        </nav>

        <nav aria-label="For landlords" className="space-y-3">
          <h2 className="text-xs font-semibold tracking-wide text-white/55">
            For landlords
          </h2>
          <ul className="space-y-2.5">
            <li><Link href="/list-property" className={linkClass}>List a property</Link></li>
            <li><Link href="/login?next=%2Fprovider" className={linkClass}>Landlord sign in</Link></li>
            <li><Link href="/signup?accountType=provider&next=%2Fprovider%2Fproperties%2Fnew" className={linkClass}>Create a landlord account</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10 bg-[#0b1e3f]/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© <CurrentYear /> De Crown Cottage · Student accommodation</p>
          <nav aria-label="Help and policies" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/faq" className="hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">FAQs</Link>
            <Link href="/support" className="hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Contact support</Link>
            <Link href="/#how-it-works" className="hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">How it works</Link>
            <Link href="/privacy" className="hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Terms</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
