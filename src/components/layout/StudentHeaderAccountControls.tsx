import Link from "next/link";

import { signOut } from "@/app/auth/actions";
import { getCurrentAccount } from "@/lib/data/account";

export default async function StudentHeaderAccountControls() {
  const { user, profile } = await getCurrentAccount();
  const name =
    profile?.full_name?.trim() || user?.user_metadata?.full_name || "Your account";
  const isStudent = profile?.role === "student";
  const destination = isStudent
    ? { href: "/account", label: "Student dashboard" }
    : profile?.role === "provider"
      ? { href: "/list-property", label: "Landlord workspace" }
      : profile?.role === "admin"
        ? { href: "/admin/reviews", label: "Admin workspace" }
        : null;

  return (
    <>
      <div className="hidden items-center gap-4 lg:flex">
        {user ? (
          <details className="group relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 bg-[var(--dark-blue)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--midnight)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56] [&::-webkit-details-marker]:hidden">
              <span className="grid size-6 place-items-center border border-white/50 font-serif text-[10px] text-white">
                {(name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("") || "DC").toUpperCase()}
              </span>
              <span>{destination?.label ?? "Your account"}</span>
              <span aria-hidden="true" className="text-[10px] text-white/80">
                ▾
              </span>
            </summary>
            <div className="navigation-popover absolute right-0 z-[60] mt-2 w-64 border border-[#e2dccf] bg-white p-2 shadow-lg shadow-black/10">
              <p className="truncate px-3 py-2 text-sm font-semibold text-[#102a56]">
                {name}
              </p>
              {destination ? (
                <Link
                  href={destination.href}
                  className="block px-3 py-2.5 text-sm font-medium text-[#102a56] hover:bg-[#f1e9dc]"
                >
                  {destination.label}
                </Link>
              ) : null}
              <form action={signOut}>
                <button
                  type="submit"
                  className="w-full px-3 py-2.5 text-left text-sm font-medium text-[#102a56] hover:bg-[#f1e9dc] focus-visible:outline-2 focus-visible:outline-[#e8622c]"
                >
                  Sign out
                </button>
              </form>
            </div>
          </details>
        ) : (
          <>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center justify-center bg-[var(--dark-blue)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--midnight)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56]"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center justify-center border border-[#102a56]/30 px-4 py-2.5 text-sm font-semibold text-[#102a56] transition-colors hover:bg-[#102a56] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
            >
              Create account
            </Link>
          </>
        )}
      </div>

      {user ? (
        <details className="relative lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center border border-[#e2dccf] bg-white px-3 text-sm font-semibold text-[#102a56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] [&::-webkit-details-marker]:hidden">
            Profile
          </summary>
          <nav aria-label="Profile navigation" className="navigation-popover absolute right-0 top-12 z-[60] w-[min(18rem,calc(100vw-2rem))] border border-[#e2dccf] bg-[#f7f4ec] p-3 shadow-lg shadow-black/10">
            {destination ? (
              <Link href={destination.href} className="block px-3 py-3 text-sm font-semibold text-[#102a56] hover:bg-white">
                {destination.label}
              </Link>
            ) : null}
            <form action={signOut}>
              <button type="submit" className="w-full px-3 py-3 text-left text-sm font-semibold text-[#102a56] hover:bg-white">
                Sign out
              </button>
            </form>
          </nav>
        </details>
      ) : (
        <Link href="/login" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap bg-[var(--dark-blue)] px-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#102a56] lg:hidden">
          Sign in
        </Link>
      )}
    </>
  );
}

export function StudentHeaderAccountFallback() {
  return (
    <>
      <span className="hidden h-10 w-32 animate-pulse bg-[#f1e9dc] lg:block" />
      <span className="h-10 w-16 animate-pulse bg-[#f1e9dc] lg:hidden" />
    </>
  );
}
