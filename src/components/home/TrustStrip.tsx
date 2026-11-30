const trustItems = [
  {
    title: "Clear costs",
    detail: "See rent and required fees before you enquire",
  },
  {
    title: "Current availability",
    detail: "Every listing shows when rooms were last confirmed",
  },
  {
    title: "Reviewed listings",
    detail: "A verified label follows a defined review process",
  },
  {
    title: "Optional inspection",
    detail: "Request a visit if seeing the home would help you decide",
  },
];

export default function TrustStrip() {
  return (
    <section
      className="bg-[var(--landing-navy)] text-white"
      aria-label="Platform trust principles"
    >
      <div className="mx-auto grid max-w-7xl gap-x-8 gap-y-6 px-5 py-8 sm:grid-cols-2 lg:grid-cols-4 lg:px-8 lg:py-9">
        {trustItems.map((item) => (
          <div
            key={item.title}
            className="border-t border-white/15 pt-4"
          >
            <p className="text-sm font-bold">{item.title}</p>
            <p className="mt-1.5 text-xs leading-5 text-white/60">
              {item.detail}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
