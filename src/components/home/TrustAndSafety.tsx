const trustPoints = [
  {
    title: "Clear price breakdowns",
    description:
      "Important costs should be visible before a student decides to continue.",
  },
  {
    title: "Availability timestamps",
    description:
      "Listings should show when room availability was last confirmed.",
  },
  {
    title: "Verification with meaning",
    description:
      "A verified label should only appear after a defined review process.",
  },
  {
    title: "Reporting and support",
    description:
      "Students need a clear way to flag suspicious information or bad experiences.",
  },
];

export default function TrustAndSafety() {
  return (
    <section className="bg-[var(--landing-navy)] py-20 text-white sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:px-8">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--landing-sky)]">
            <span
              aria-hidden="true"
              className="h-px w-8 bg-[var(--landing-orange)]"
            />
            Before you decide
          </p>
          <h2 className="mt-5 max-w-xl font-serif text-4xl leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            Know the details.
            <br />
            Then make the move.
          </h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
            A listing is a starting point, not a guarantee. Review what is
            provided, ask questions, and request a visit if it would help.
            Inspection is optional.
          </p>
        </div>

        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {trustPoints.map((point) => (
            <article
              key={point.title}
              className="border-t border-white/15 pt-5"
            >
              <span
                aria-hidden="true"
                className="block h-0.5 w-8 bg-[var(--landing-orange)]"
              />
              <h3 className="mt-4 text-lg font-bold">{point.title}</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-white/65">
                {point.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
