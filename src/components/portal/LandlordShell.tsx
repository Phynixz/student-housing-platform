"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { signOut } from "@/app/auth/actions";
import StatusPill from "@/components/portal/StatusPill";
import {
  providerTypeLabel,
  verificationStatusMeta,
} from "@/lib/portal-status";

type NavIconName =
  | "dashboard"
  | "properties"
  | "submit"
  | "performance"
  | "activity"
  | "reports"
  | "documents"
  | "settings"
  | "support"
  | "marketplace";

interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  exact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/provider", label: "Overview", icon: "dashboard", exact: true },
      { href: "/provider/properties", label: "Properties", icon: "properties" },
      { href: "/provider/activity", label: "Agency activity", icon: "activity" },
    ],
  },
  {
    label: "Insights & records",
    items: [
      { href: "/provider/performance", label: "Performance", icon: "performance" },
      { href: "/provider/reports", label: "Reports", icon: "reports" },
      { href: "/provider/documents", label: "Documents", icon: "documents" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/provider/settings", label: "Settings", icon: "settings" },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((group) => group.items),
  {
    href: "/provider/properties/new",
    label: "Register a hostel",
    icon: "submit",
    exact: true,
  },
];

function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-[1.15rem] w-[1.15rem]",
  };

  switch (name) {
    case "submit":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
          <path d="M4 4h16v16H4z" />
        </svg>
      );
    case "properties":
      return (
        <svg {...common}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V21h14V9.5" />
          <path d="M9.5 21v-6h5v6" />
        </svg>
      );
    case "performance":
      return (
        <svg {...common}>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          <path d="M3 12h4l2.5-7 4 14 2.5-7h5" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
          <path d="M14 3v6h6" />
          <path d="M8 13h8M8 17h5" />
        </svg>
      );
    case "documents":
      return (
        <svg {...common}>
          <path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
          <path d="M14 3v5h5" />
          <path d="M9 13h6M9 17h4" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.12.39.5.66.95.66H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1Z" />
        </svg>
      );
    case "support":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.6 9a2.5 2.5 0 1 1 3.6 2.25c-.8.45-1.2 1-1.2 1.75" />
          <path d="M12 17h.01" />
        </svg>
      );
    case "marketplace":
      return (
        <svg {...common}>
          <path d="M3 9h18l-1.5-5H4.5L3 9Z" />
          <path d="M5 9v11h14V9" />
          <path d="M9 20v-6h6v6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
  }
}

interface LandlordShellProps {
  provider: {
    displayName: string | null;
    type: string;
    verificationStatus: string;
  };
  account: {
    name: string;
    email: string;
  };
  children: ReactNode;
}

function initials(name: string, email: string) {
  const source = name.trim() || email.trim();
  const parts = source.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return source.slice(0, 2).toUpperCase() || "DC";
}

export default function LandlordShell({
  provider,
  account,
  children,
}: LandlordShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const verification = verificationStatusMeta(provider.verificationStatus);
  const avatar = initials(account.name, account.email);

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!open) {
      drawer?.close();
      return;
    }

    drawer?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) drawerRef.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);

    return () => {
      document.body.style.overflow = previous;
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  const activeHref = ALL_NAV_ITEMS.filter((item) =>
    pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`)),
  ).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const navLink = (item: NavItem, onNavigate?: () => void) => {
    const active = activeHref === item.href;

    return (
      <Link
        key={item.href}
        href={item.href}
        onNavigate={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          active
            ? "bg-[var(--portal-navy)] text-white shadow-sm"
            : "text-[var(--portal-navy)]/75 hover:bg-[var(--portal-sand)]/70 hover:text-[var(--portal-navy)]"
        }`}
      >
        <span
          className={
            active
              ? "text-[#f2c572]"
              : "text-[var(--portal-muted)] group-hover:text-[var(--portal-navy)]"
          }
        >
          <NavIcon name={item.icon} />
        </span>
        <span className="truncate">{item.label}</span>
        {active ? (
          <span
            aria-hidden="true"
            className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--portal-orange)]"
          />
        ) : null}
      </Link>
    );
  };

  const sidebarBody = (onNavigate?: () => void) => (
    <>
      <div className="border-b border-[var(--portal-line)] px-5 pb-5 pt-6">
        <Link
          href="/provider"
          onNavigate={onNavigate}
          className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--portal-orange)]"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--portal-navy)] font-serif text-sm font-semibold tracking-tight text-white">
            DC
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[var(--portal-orange)]"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-serif text-base font-semibold tracking-tight text-[var(--portal-navy)]">
              De Crown Cottage
            </span>
            <span className="block font-mono text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-[var(--portal-muted)]">
              Landlord portal
            </span>
          </span>
        </Link>

        <div className="mt-5 rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] px-3.5 py-3">
          <p className="truncate text-xs font-semibold text-[var(--portal-navy)]">
            {provider.displayName || "Your portfolio"}
          </p>
          <p className="mt-0.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[var(--portal-muted)]">
            {providerTypeLabel(provider.type)}
          </p>
          <div className="mt-2.5">
            <StatusPill label={verification.label} tone={verification.tone} />
          </div>
        </div>

        <Link
          href="/provider/properties/new"
          onNavigate={onNavigate}
          aria-current={activeHref === "/provider/properties/new" ? "page" : undefined}
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--portal-orange)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#d35421]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="h-4 w-4"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Register a hostel
        </Link>
      </div>

      <nav
        className="portal-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="Landlord portal"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-[var(--portal-muted)]">
              {group.label}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.href}>{navLink(item, onNavigate)}</li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--portal-line)] p-3">
        <div className="rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--portal-navy)] text-[0.65rem] font-bold text-white">
              {avatar}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--portal-navy)]">
                {account.name}
              </p>
              <p className="truncate text-[0.65rem] text-[var(--portal-muted)]">
                {account.email}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Link
              href="/explore"
              className="flex-1 rounded-lg border border-[var(--portal-line-strong)] bg-white px-3 py-2 text-center text-[0.7rem] font-semibold text-[var(--portal-navy)] transition hover:border-[var(--portal-navy)]/30"
            >
              Public site
            </Link>
            <form action={signOut} className="flex-1">
              <button
                type="submit"
                className="w-full rounded-lg border border-[var(--portal-line-strong)] bg-white px-3 py-2 text-[0.7rem] font-semibold text-[var(--portal-navy)] transition hover:border-[var(--portal-navy)]/30"
              >
                Sign out
              </button>
            </form>
          </div>
          <Link
            href="/support"
            className="mt-2 block rounded-lg border border-[var(--portal-line-strong)] bg-white px-3 py-2 text-center text-[0.7rem] font-semibold text-[var(--portal-navy)] transition hover:border-[var(--portal-navy)]/30"
          >
            Contact support
          </Link>
        </div>
      </div>
    </>
  );

  const mobileTabs: NavItem[] = [
    { href: "/provider", label: "Overview", icon: "dashboard", exact: true },
    { href: "/provider/properties", label: "Properties", icon: "properties" },
    { href: "/provider/performance", label: "Performance", icon: "performance" },
    { href: "/provider/activity", label: "Activity", icon: "activity" },
  ];

  return (
    <div className="min-h-screen">
      <a className="skip-to-content" href="#landlord-content">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-[var(--portal-line)] bg-white text-[var(--portal-navy)] min-[1200px]:flex">
        {sidebarBody()}
      </aside>

      <header className="sticky top-0 z-20 border-b border-[var(--portal-line)] bg-[var(--portal-paper)]/95 backdrop-blur-sm min-[1200px]:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <Link href="/provider" className="flex min-w-0 items-center gap-2.5">
            <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--portal-navy)] font-serif text-xs font-semibold text-white">
              DC
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-[var(--portal-paper)] bg-[var(--portal-orange)]"
              />
            </span>
            <span className="truncate font-serif text-sm font-semibold text-[var(--portal-navy)]">
              Landlord portal
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/provider/properties/new"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[var(--portal-orange)] px-3 text-xs font-semibold text-white"
            >
              <span aria-hidden="true">+</span>
              Register
            </Link>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="portal-drawer"
              aria-label="Open portal menu"
              className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--portal-line)] bg-white px-3 text-xs font-semibold text-[var(--portal-navy)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-4 w-4"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              Menu
            </button>
          </div>
        </div>
        <nav aria-label="Main landlord sections" className="grid grid-cols-4 border-t border-[var(--portal-line)] bg-white px-1">
          {mobileTabs.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={activeHref === item.href ? "page" : undefined}
              className="flex min-h-11 items-center justify-center border-b-2 border-transparent px-1.5 text-center text-xs font-semibold text-[var(--portal-navy)] hover:bg-[var(--portal-paper)] aria-[current=page]:border-[var(--portal-orange)] aria-[current=page]:bg-[var(--portal-paper)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <dialog
        id="portal-drawer"
        ref={drawerRef}
        aria-label="Portal menu"
        onClose={() => setOpen(false)}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[86%] max-w-[320px] bg-white text-[var(--portal-navy)] shadow-2xl backdrop:bg-[var(--portal-navy-deep)]/55 open:flex open:flex-col"
      >
          <div className="flex justify-end px-3 pt-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close portal menu"
              className="flex size-11 items-center justify-center rounded-md border border-[var(--portal-line)] text-[#102a56]/70 transition hover:bg-[var(--portal-paper)] hover:text-[#102a56]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-4 w-4"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {sidebarBody(() => setOpen(false))}
      </dialog>

      <div className="min-[1200px]:pl-[268px]">
        <main id="landlord-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 xl:px-10 xl:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
