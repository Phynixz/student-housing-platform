const steps = [
  {
    number: "01",
    title: "Search by campus and budget",
    description:
      "Start with where you study, what you can afford, and the room type that suits you.",
  },
  {
    number: "02",
    title: "Compare the important details",
    description:
      "Check price, facilities, availability, location context and trust information side by side.",
  },
  {
    number: "03",
    title: "Plan your academic year",
    description:
      "Review a room type’s annual cost and session. An inspection is optional if you would like to visit.",
  },
];

export default function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 bg-[var(--landing-sand)] py-20 sm:scroll-mt-28 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--landing-orange)]">
              Three simple steps
            </p>
            <h2 className="mt-4 max-w-xl font-serif text-4xl leading-[1.05] tracking-[-0.03em] text-[var(--forest)] sm:text-5xl">
              From first search
              <br />
              to a clear choice.
            </h2>
          </div>
          <p className="max-w-xl leading-7 text-[var(--muted)] lg:justify-self-end">
            A more considered way to find somewhere near campus, without
            confusing an enquiry with a confirmed room.
          </p>
        </div>

        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((step) => (
            <li key={step.number} className="relative">
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-bold tracking-[0.2em] text-[var(--landing-orange)]">
                  {step.number}
                </span>
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-[var(--forest)]/15"
                />
              </div>

              <h3 className="mt-5 max-w-xs font-serif text-2xl leading-[1.1] text-[var(--forest)] sm:text-3xl">
                {step.title}
              </h3>
              <p className="mt-3 max-w-sm text-sm leading-6 text-[var(--muted)]">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
