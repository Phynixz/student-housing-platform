"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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

const MONITORING_NAV: NavItem[] = [
  { href: "/provider", label: "Dashboard", icon: "dashboard", exact: true },
  { href: "/provider/properties", label: "My Properties", icon: "properties" },
  {
    href: "/provider/performance",
    label: "Property Performance",
    icon: "performance",
  },
  {
    href: "/provider/activity",
    label: "Agency Activities",
    icon: "activity",
  },
  { href: "/provider/reports", label: "Reports", icon: "reports" },
  { href: "/provider/documents", label: "Documents", icon: "documents" },
];

const ACCOUNT_NAV: NavItem[] = [
  { href: "/provider/settings", label: "Settings", icon: "settings" },
  { href: "/support", label: "Contact support", icon: "support" },
  { href: "/explore", label: "Marketplace", icon: "marketplace" },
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

  return source.slice(0, 2).toUpperCase() || "SH";
}

export default function LandlordShell({
  provider,
  account,
  children,
}: LandlordShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const verification = verificationStatusMeta(provider.verificationStatus);
  const avatar = initials(account.name, account.email);

  const closeDrawer = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (open) {
      closeButtonRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeDrawer]);

  const isActive = (item: NavItem) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const navLink = (item: NavItem, onNavigate?: () => void) => {
    const active = isActive(item);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          active
            ? "bg-white/[0.13] text-white"
            : "text-white/60 hover:bg-white/[0.07] hover:text-white"
        }`}
      >
        <span
          className={
            active
              ? "text-[var(--portal-gold)]"
              : "text-white/40 group-hover:text-white/75"
          }
        >
          <NavIcon name={item.icon} />
        </span>
        <span className="truncate">{item.label}</span>
        {active ? (
          <span
            aria-hidden="true"
            className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--portal-gold)]"
          />
        ) : null}
      </Link>
    );
  };

  const sidebarBody = (onNavigate?: () => void) => (
    <>
      <div className="px-5 pb-5 pt-6">
        <Link
          href="/provider"
          onClick={onNavigate}
          className="flex items-center gap-3"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--portal-gold)] text-sm font-black tracking-tight text-[var(--portal-navy)]">
            SH
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold tracking-tight text-white">
              Student Housing
            </span>
            <span className="block text-[0.62rem] font-bold uppercase tracking-[0.18em] text-white/45">
              Landlord portal
            </span>
          </span>
        </Link>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-3">
          <p className="truncate text-xs font-semibold text-white">
            {provider.displayName || "Your portfolio"}
          </p>
          <p className="mt-0.5 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-white/45">
            {providerTypeLabel(provider.type)}
          </p>
          <div className="mt-2.5">
            <StatusPill label={verification.label} tone={verification.tone} />
          </div>
        </div>
      </div>

      <nav
        className="portal-scroll flex-1 overflow-y-auto px-3 pb-5"
        aria-label="Landlord portal"
      >
        <p className="px-3 pb-2 pt-1 text-[0.58rem] font-bold uppercase tracking-[0.2em] text-white/35">
          Monitoring
        </p>
        <ul className="space-y-1">
          {MONITORING_NAV.map((item) => (
            <li key={item.href}>{navLink(item, onNavigate)}</li>
          ))}
        </ul>

        <p className="px-3 pb-2 pt-6 text-[0.58rem] font-bold uppercase tracking-[0.2em] text-white/35">
          Account
        </p>
        <ul className="space-y-1">
          {ACCOUNT_NAV.map((item) => (
            <li key={item.href}>{navLink(item, onNavigate)}</li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="rounded-xl bg-white/[0.06] p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[0.65rem] font-bold text-white">
              {avatar}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {account.name}
              </p>
              <p className="truncate text-[0.65rem] text-white/45">
                {account.email}
              </p>
            </div>
          </div>
          <form action={signOut} className="mt-3">
            <button
              type="submit"
              className="w-full rounded-lg border border-white/15 px-3 py-2 text-[0.7rem] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
        <p className="mt-3 px-1 text-[0.58rem] leading-4 text-white/35">
          Read-only monitoring. De Crown Agency manages operations.
        </p>
      </div>
    </>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col bg-[var(--portal-navy)] lg:flex">
        {sidebarBody()}
      </aside>

      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-[var(--portal-line)] bg-[var(--portal-paper)]/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          ref={menuButtonRef}
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="portal-drawer"
          aria-label="Open portal menu"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--portal-line)] bg-white text-[var(--portal-navy)]"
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
        </button>

        <Link href="/provider" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--portal-navy)] text-[0.6rem] font-black text-white">
            SH
          </span>
          <span className="text-sm font-semibold tracking-tight text-[var(--portal-navy)]">
            Landlord portal
          </span>
        </Link>

        <span className="rounded-full border border-[var(--portal-line)] bg-white px-2 py-1 text-[0.56rem] font-bold uppercase tracking-[0.1em] text-[var(--portal-muted)]">
          Read-only
        </span>
      </header>

      <div
        className={`fixed inset-0 z-50 lg:hidden ${
          open ? "visible" : "invisible pointer-events-none"
        }`}
        aria-hidden={!open}
      >
        <button
          type="button"
          aria-label="Close portal menu"
          onClick={() => {
            closeDrawer();
            menuButtonRef.current?.focus();
          }}
          tabIndex={open ? 0 : -1}
          className={`absolute inset-0 bg-[var(--portal-navy-deep)]/55 transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          id="portal-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Portal menu"
          className={`absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col bg-[var(--portal-navy)] text-white shadow-2xl transition-transform duration-300 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex justify-end px-3 pt-3">
            <button
              type="button"
              ref={closeButtonRef}
              onClick={() => {
                closeDrawer();
                menuButtonRef.current?.focus();
              }}
              aria-label="Close portal menu"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-white/70 transition hover:bg-white/10 hover:text-white"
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
          {sidebarBody(closeDrawer)}
        </div>
      </div>

      <div className="lg:pl-[264px]">
        <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
