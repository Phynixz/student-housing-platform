import Link from "next/link";

const trustPoints = [
  {
    title: "Clear price breakdowns",
    description:
      "Important costs should be visible before a student decides to continue.",
  },
  {
    title: "Session-specific availability",
    description:
      "Choose an academic session to check verified physical-room capacity. A room is checked again before a hold.",
  },
  {
    title: "Verification with meaning",
    description:
      "A verified label should only appear after a defined review process.",
  },
  {
    title: "Reporting and support",
    description:
      "Report a concern on a property page or contact support if something does not look right.",
  },
];

export default function TrustAndSafety() {
  return (
    <section className="bg-[#102a56] py-14 text-white lg:py-16">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-8">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#ffba96]">
            Before you decide
          </p>
          <h2 className="mt-3 max-w-md font-serif text-3xl leading-tight sm:text-4xl">
            Know what you are choosing.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/75">
            A listing is a starting point, not a guarantee. Review what is
            provided, ask questions, and request a visit if it would help.
            Inspection is optional.
          </p>
          <Link
            href="/support"
            className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-white underline decoration-[#e8622c] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Get student support
          </Link>
        </div>

        <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
          {trustPoints.map((point) => (
            <article
              key={point.title}
              className="border-t border-white/25 pt-4"
            >
              <h3 className="text-sm font-semibold">{point.title}</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-white/75">
                {point.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
