import Link from "next/link";

import { getCurrentAccount } from "@/lib/data/account";

const primaryLinkClass =
  "inline-flex min-h-11 items-center justify-center bg-[#102a56] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1b3d72] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]";

const secondaryLinkClass =
  "text-sm font-semibold text-[#102a56] underline decoration-[#e8622c] underline-offset-4 hover:text-[#c94e1d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]";

export default async function PublicEntryPoints() {
  const { user, profile } = await getCurrentAccount();
  const role = profile?.role;

  return (
    <section
      aria-labelledby="entry-points-title"
      className="border-b border-[#e2dccf] bg-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="mb-6 max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-[#c94e1d]">
            TWO CLEAR WAYS TO USE DE CROWN COTTAGE
          </p>
          <h2
            id="entry-points-title"
            className="mt-2 font-serif text-2xl font-semibold text-[#102a56] sm:text-3xl"
          >
            Find a room, or submit a property.
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <article className="flex flex-col border border-[#102a56]/15 bg-[#f7f4ec] p-5 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#c94e1d]">
              For students
            </p>
            <h3 className="mt-2 font-serif text-xl font-semibold text-[#102a56]">
              Explore accommodation and choose your room.
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#102a56]/75">
              Browse published properties first. Sign in or create a student
              account when you are ready to save a home or request a room hold.
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5">
              {role === "student" ? (
                <>
                  <Link href="/account" className={primaryLinkClass}>
                    Open student dashboard
                  </Link>
                  <Link href="/explore" className={secondaryLinkClass}>
                    Explore accommodation
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/explore" className={primaryLinkClass}>
                    Explore accommodation
                  </Link>
                  {user ? (
                    <Link
                      href="/login?next=%2Faccount"
                      className={secondaryLinkClass}
                    >
                      Sign in to a student account
                    </Link>
                  ) : (
                    <>
                      <Link
                        href="/login?next=%2Faccount"
                        className={secondaryLinkClass}
                      >
                        Student sign in
                      </Link>
                      <Link
                        href="/signup?accountType=student&next=%2Faccount"
                        className={secondaryLinkClass}
                      >
                        Create a student account
                      </Link>
                    </>
                  )}
                </>
              )}
            </div>
          </article>

          <article className="flex flex-col border border-[#102a56]/15 bg-white p-5 sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#c94e1d]">
              For landlords
            </p>
            <h3 className="mt-2 font-serif text-xl font-semibold text-[#102a56]">
              Share your property with students.
            </h3>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#102a56]/75">
              Submit property details for De Crown Agency review. The agency
              retains control of inventory, pricing approval, and operations.
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-5">
              {role === "provider" ? (
                <>
                  <Link href="/provider" className={primaryLinkClass}>
                    Open landlord portal
                  </Link>
                  <Link
                    href="/provider/properties/new"
                    className={secondaryLinkClass}
                  >
                    Submit a property
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/list-property" className={primaryLinkClass}>
                    List a property
                  </Link>
                  {user ? (
                    <Link
                      href="/login?next=%2Fprovider"
                      className={secondaryLinkClass}
                    >
                      Sign in with a landlord account
                    </Link>
                  ) : (
                    <>
                      <Link
                        href="/login?next=%2Fprovider"
                        className={secondaryLinkClass}
                      >
                        Landlord sign in
                      </Link>
                      <Link
                        href="/signup?accountType=provider&next=%2Fprovider%2Fproperties%2Fnew"
                        className={secondaryLinkClass}
                      >
                        Create a landlord account
                      </Link>
                    </>
                  )}
                </>
              )}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function PublicEntryPointsFallback() {
  return (
    <section
      aria-hidden="true"
      className="border-b border-[#e2dccf] bg-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="h-8 w-72 animate-pulse bg-[#f1e9dc]" />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="h-48 animate-pulse border border-[#102a56]/10 bg-[#f7f4ec]" />
          <div className="h-48 animate-pulse border border-[#102a56]/10 bg-[#f7f4ec]" />
        </div>
      </div>
    </section>
  );
}
