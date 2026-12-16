"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

const links = [
  { href: "/explore", label: "Explore" },
  { href: "/book", label: "Book Room" },
  { href: "/list-property", label: "List Property" },
  { href: "/support", label: "Support" },
];

export function StudentPrimaryNavigationFallback() {
  return (
    <div className="flex items-center">
      <nav
        aria-label="Primary navigation"
        className="hidden items-center gap-5 text-sm font-medium text-[var(--dark-blue)] lg:flex xl:gap-7"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex min-h-11 items-center border-b-2 border-transparent hover:border-[#102a56]/25 hover:text-[#102a56]"
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <details className="lg:hidden">
        <summary className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-[#102a56] hover:bg-[#f1e9dc] [&::-webkit-details-marker]:hidden">
          Menu
        </summary>
        <nav
          aria-label="Mobile navigation"
          className="navigation-popover absolute inset-x-0 top-full z-[60] border-t border-[#e2dccf] bg-[#f7f4ec] p-2 shadow-lg"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="block px-3 py-3 text-sm font-medium text-[#102a56] hover:bg-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </details>
    </div>
  );
}

function isLinkActive(pathname: string, href: string) {
  if (href === "/support") {
    return pathname === "/support" || pathname === "/faq";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function StudentPrimaryNavigation() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex items-center" onKeyDown={(event) => {
      if (event.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        trigger.current?.focus();
      }
    }}>
      <nav
        aria-label="Primary navigation"
        className="hidden items-center gap-5 text-sm font-medium text-[var(--dark-blue)] lg:flex xl:gap-7"
      >
        {links.map((link) => {
          const active = isLinkActive(pathname, link.href);

          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center border-b-2 transition-colors hover:text-[#102a56] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8622c] ${
                active
                  ? "border-[#e8622c] text-[#102a56]"
                  : "border-transparent hover:border-[#102a56]/25"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <button
        ref={trigger}
        type="button"
        aria-expanded={mobileOpen}
        aria-controls="student-mobile-navigation"
        aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setMobileOpen((open) => !open)}
        className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-[#102a56] hover:bg-[#f1e9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] lg:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="h-5 w-5"
        >
          {mobileOpen ? (
            <path d="m6 6 12 12M18 6 6 18" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" />
          )}
        </svg>
      </button>

      <nav
        id="student-mobile-navigation"
        aria-label="Mobile navigation"
        hidden={!mobileOpen}
        className="navigation-popover absolute inset-x-0 top-full border-t border-[#e2dccf] bg-[#f7f4ec] px-4 py-3 shadow-lg lg:hidden"
      >
        {links.map((link) => {
          const active = isLinkActive(pathname, link.href);

          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
              className={`block border-l-2 px-3 py-3 text-sm font-medium ${
                active
                  ? "border-[#e8622c] bg-white/70 text-[#102a56]"
                  : "border-transparent text-[#102a56]/80 hover:bg-white/70 hover:text-[#102a56]"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
