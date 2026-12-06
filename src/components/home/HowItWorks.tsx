const steps = [
  {
    number: "01. Explore",
    title: "Find a residence",
    description: "Browse without signing up. Compare location, facilities and annual pricing.",
  },
  {
    number: "02. Review",
    title: "Choose your session and room",
    description: "Check verified capacity for an open session, choose an exact room and review its costs. An inspection is optional.",
  },
  {
    number: "03. Reserve",
    title: "Track your room hold",
    description: "Sign in to request a hold. An uninitiated hold expires after five minutes. Checkout is not available yet, and a hold alone does not confirm accommodation.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 border-t border-[#e2dccf] bg-[#f1e9dc] py-14 lg:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-9 max-w-xl space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#c94e1d]">A clear route to a room</p>
          <h2 className="font-serif text-2xl font-medium text-[#102a56] sm:text-3xl">How booking works</h2>
          <p className="text-sm leading-relaxed text-slate-600">Browse first. Sign in only when you are ready to reserve a specific room.</p>
        </div>
        <ol className="grid gap-x-8 gap-y-7 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.number} className="space-y-2.5 border-t-2 border-[#102a56] pt-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c94e1d]">{step.number}</p>
              <h3 className="font-serif text-xl font-medium text-[#102a56]">{step.title}</h3>
              <p className="text-sm leading-relaxed text-slate-600">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
