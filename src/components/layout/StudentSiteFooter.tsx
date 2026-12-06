import Link from "next/link";

export default function StudentSiteFooter() {
  return (
    <footer className="border-t border-[#e2dccf] bg-[#f7f4ec] text-[#102a56]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 border-b border-[#e2dccf] pb-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <p className="font-serif text-xl font-medium">De Crown Cottage</p>
            <p className="max-w-sm text-sm leading-relaxed text-slate-600">
              A considered way to find student accommodation: browse freely,
              compare annual costs and choose an exact physical room.
            </p>
          </div>
          <div className="space-y-2.5 md:col-span-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Your stay</p>
            <ul className="space-y-2 text-sm text-slate-700">
              <li><Link href="/explore" className="hover:underline">Explore residences</Link></li>
              <li><Link href="/#how-it-works" className="hover:underline">How booking works</Link></li>
              <li><Link href="/account" className="hover:underline">Student dashboard</Link></li>
            </ul>
          </div>
          <div className="space-y-2.5 md:col-span-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Student support</p>
            <ul className="space-y-2 text-sm text-slate-700">
              <li><Link href="/support" className="hover:underline">Support</Link></li>
              <li><Link href="/faq" className="hover:underline">FAQs</Link></li>
            </ul>
          </div>
          <div className="space-y-2.5 md:col-span-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Information</p>
            <ul className="space-y-2 text-sm text-slate-700">
              <li><Link href="/privacy" className="hover:underline">Privacy</Link></li>
              <li><Link href="/terms" className="hover:underline">Terms</Link></li>
              <li><Link href="/list-property" className="hover:underline">List a property</Link></li>
            </ul>
          </div>
        </div>
        <p className="pt-6 text-xs text-slate-500">
          De Crown Cottage <span className="px-1 text-[#e8622c]">·</span> Student accommodation
        </p>
      </div>
    </footer>
  );
}
