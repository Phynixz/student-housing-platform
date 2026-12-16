import Image from "next/image";
import Link from "next/link";

interface ProviderEntryContentProps {
  variant: "guest" | "student" | "provider" | "admin" | "unavailable";
}

const actions = {
  guest: { href: "/signup?accountType=provider&next=/provider/properties/new", label: "Create a landlord account" },
  student: { href: "/account", label: "Open tenant portal" },
  provider: { href: "/provider/onboarding?next=/provider/properties/new", label: "Set up your landlord profile" },
  admin: { href: "/admin/reviews", label: "Open agency reviews" },
  unavailable: { href: "/support", label: "Contact support" },
};

const listingSteps = [
  { title: "Prepare the listing", detail: "Have the hostel address, university, recent photos and a description ready." },
  { title: "Propose the details and rent", detail: "Report the physical room count and propose the annual rent and required fees. Add the amenities students can expect." },
  { title: "Follow the agency review", detail: "Submit your listing for review and use the landlord portal to act on feedback. Approved listings appear in student search." },
];

export default function ProviderEntryContent({ variant }: ProviderEntryContentProps) {
  const action = actions[variant];
  const secondary = variant === "guest" || variant === "student";
  return (
    <>
      <section className="dc-journey border-b border-[var(--dc-line)]">
        <div className="dc-wrap grid gap-5 py-7 sm:gap-7 sm:py-10 lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)]">
          <div className="flex min-w-0 flex-col justify-center px-1 py-3 lg:py-8">
            <p className="dc-kicker">For landlords & property managers</p>
            <h1 className="dc-display mt-3 max-w-[12ch] text-[clamp(3rem,5.9vw,5.65rem)] text-[var(--dc-navy)]">List your student residence.</h1>
            <p className="mt-4 max-w-md text-base leading-7 text-[var(--dc-muted)]">Prepare your hostel listing, propose the annual rent, and follow each agency review from your landlord portal.</p>
            {variant === "student" ? <p className="mt-4 text-sm text-[var(--dc-muted)]">To list a residence, switch to a landlord account.</p> : null}
            {variant === "unavailable" ? <p role="status" className="mt-4 text-sm text-[var(--dc-muted)]">We could not confirm your landlord access. Contact support for help.</p> : null}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href={action.href} className="dc-button">
                {action.label} <span aria-hidden="true">→</span>
              </Link>
              {secondary ? (
                <Link href="/login?next=%2Fprovider%2Fproperties%2Fnew" className="dc-button-outline">
                  {variant === "guest" ? "Landlord sign in" : "Switch to landlord sign in"}
                </Link>
              ) : null}
            </div>
          </div>
          <figure className="relative min-h-58 overflow-hidden rounded-2xl bg-[var(--dc-mist)] sm:min-h-78 lg:min-h-full lg:rounded-tr-[4rem]">
            <Image src="/images/landlord-hostel-exterior.webp" alt="Illustrative stucco student hostel with a shaded balcony" fill sizes="(min-width: 1024px) 49vw, 100vw" className="object-cover object-[center_55%]" />
            <figcaption className="absolute bottom-3 right-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[var(--dc-navy)]">Illustrative residence</figcaption>
          </figure>
        </div>
      </section>
      <section className="dc-wrap py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="dc-display text-3xl text-[var(--ink)] sm:text-5xl">Before you publish</h2>
          <Link href="/support" className="inline-flex min-h-10 items-center text-sm font-bold text-[var(--ink)] underline decoration-[var(--gold)] underline-offset-4">Get help with your listing</Link>
        </div>
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {listingSteps.map(({ title, detail }, index) => (
            <li key={title} className="dc-panel grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
              <span aria-hidden="true" className="booking-stage-number">{index + 1}</span>
              <div>
                <h3 className="font-serif text-xl font-semibold text-[var(--ink)]">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
