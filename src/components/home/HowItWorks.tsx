import Link from "next/link";

const steps = [
  { title: "Make a shortlist", description: "Look at location, photos and facilities. Compare annual rent and required fees." },
  { title: "Choose a room", description: "See individual rooms and their availability. You can request a visit before deciding." },
  { title: "Request a hold", description: "Sign in to request a temporary hold on the exact room. Follow its status in your tenant portal." },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-[#eaf1f8]">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-16 lg:px-10">
        <div>
          <h2 className="max-w-sm font-serif text-4xl leading-[1.02] tracking-tight text-[var(--ink)] sm:text-5xl">From browsing<br />to a room hold</h2>
          <Link href="/book" className="mt-5 inline-flex min-h-11 items-center gap-3 border-b-2 border-[var(--gold)] text-sm font-bold text-[var(--ink)]">Plan a booking <span aria-hidden="true">→</span></Link>
        </div>
        <ol className="border-y border-[#c8d6e7]">
          {steps.map(({ title, description }, index) => (
            <li key={title} className="grid grid-cols-[2.7rem_minmax(0,1fr)] gap-3 border-b border-[#c8d6e7] py-4 last:border-b-0 sm:py-5">
              <span className="font-mono text-sm text-[var(--emerald)]" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-serif text-xl font-semibold text-[var(--ink)]">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{description}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-sm text-[var(--muted)] lg:col-start-2">Room payments are currently unavailable. Check your booking status for updates.</p>
      </div>
      <div className="bg-[#102a56] text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl">Manage a student residence?</h2>
            <p className="mt-1 text-sm text-white/80">Prepare a listing for De Crown Agency to review.</p>
          </div>
          <Link href="/list-property" className="inline-flex min-h-11 w-fit items-center gap-3 rounded-lg border border-white/40 px-4 text-sm font-semibold hover:bg-white/10">List a property <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </section>
  );
}
