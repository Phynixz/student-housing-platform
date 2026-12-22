"use client";

import { staffHome, canAccess, type StaffRole } from "@/lib/admin/permissions";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { adminSignOut } from "@/app/admin/sign-in/actions";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";

const groups = [
  {
    label: "Workspace",
    items: [
      { href: "/admin", section: "overview", label: "Overview", icon: "overview" },
      { href: "/admin/notifications", section: "notifications", label: "Notifications", icon: "bell" },
    ],
  },
  {
    label: "Portfolio",
    items: [
      { href: "/admin/properties", section: "properties", label: "Properties", icon: "property" },
      { href: "/admin/reviews", section: "reviews", label: "Property reviews", icon: "review" },
      { href: "/admin/rooms", section: "rooms", label: "Rooms & occupancy", icon: "rooms" },
      { href: "/admin/inventory", section: "inventory", label: "Room registration", icon: "register" },
      { href: "/admin/inventory?view=institutions", section: "institutions", label: "Institutions", icon: "institution" },
      { href: "/admin/inventory?view=sessions", section: "sessions", label: "Academic sessions", icon: "calendar" },
    ],
  },
  {
    label: "People & stays",
    items: [
      { href: "/admin/students", section: "students", label: "Students", icon: "student" },
      { href: "/admin/landlords", section: "landlords", label: "Landlords", icon: "clients" },
      { href: "/admin/bookings", section: "bookings", label: "Bookings", icon: "calendar" },
      { href: "/admin/applications", section: "applications", label: "Applications", icon: "file" },
      { href: "/admin/inspections", section: "inspections", label: "Inspections", icon: "review" },
      { href: "/admin/operations", section: "operations", label: "Support & reports", icon: "support" },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/admin/payments", section: "payments", label: "Payments", icon: "payments" },
      { href: "/admin/payments/ledger", section: "ledger", label: "Transaction ledger", icon: "file" },
      { href: "/admin/payments?view=cancellations", section: "cancellations", label: "Cancellations & refunds", icon: "return" },
      { href: "/admin/payments/reports", section: "finance-reports", label: "Financial reports", icon: "analytics" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin/reports", section: "reports", label: "Operational reports", icon: "analytics" },
      { href: "/admin/staff", section: "staff", label: "Staff & permissions", icon: "clients" },
      { href: "/admin/settings", section: "settings", label: "System settings", icon: "settings" },
    ],
  },
] as const;

const iconPaths = {
  bell: "M4 17h16l-2-3V9a6 6 0 1 0-12 0v5zM10 20a2 2 0 0 0 4 0",
  register: "M4 21V3h13v7M8 7h5M8 12h3m5 2v8m-4-4h8",
  student: "M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v8",
  calendar: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h3m4 0h3M7 17h3",
  institution: "M2 9l10-6 10 6zM5 12v6m7-6v6m7-6v6M2 21h20",
  return: "M8 4 3 9l5 5M3 9h12a5 5 0 0 1 0 10H8",
  analytics: "M4 4v16h17M9 16v-5m5 5V5m5 11V8",
  settings: "M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10M7 4h4v4H7zm7 6h4v4h-4zm-7 6h4v4H7z",
  overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  review: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 9 2 2 4-4",
  property: "M4 21V7l8-4 8 4v14H4Zm4-10h2m4 0h2m-8 4h2m4 0h2M10 21v-3h4v3",
  clients:
    "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  rooms: "m3 10 9-7 9 7v10H3zM10 20v-7h4v7",
  support: "M4 5h16v11H9l-5 4zM8 9h8m-8 3h5",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  payments: "M3 5h18v14H3zM3 10h18m-14 5h4",
  exit: "M10 4H4v16h6m4-12 4 4-4 4m4-4H9",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m5 5 14 14M19 5 5 19",
  external: "M13 4h7v7m0-7-9 9m7 0v7H4V6h7",
  brand: "m2 11 10-8 10 8M5 9v12h14V9M10 21v-7h4v7",
};

const roleLabels: Record<StaffRole, string> = {
  owner: "Owner",
  manager: "Manager",
  finance: "Finance",
  support: "Support",
};

export type Section = "activity" | "clients" | (typeof groups)[number]["items"][number]["section"];

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="16"
      height="16"
      className="size-4 shrink-0"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

export default function AdminWorkspaceNav({
  role,
  current,
  children,
}: {
  role: StaffRole;
  current: Section;
  children: React.ReactNode;
}) {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    // Preserve section bookmarks created before sections had their own URLs.
    if (!params.has("view") && !params.has("error") && !params.has("message")) {
      const key=location.hash.slice(1);
      const view=current==="operations" && ["support","maintenance","resolutions","institutions","audit"].includes(key) ? key
        : current==="inventory" && key==="sessions" ? "sessions"
        : current==="payments" && key==="payout-setup" ? "payouts"
        : current==="payments" && key==="holds" ? "holds"
        : current==="payments" && key==="financial-review" ? "cancellations" : undefined;
      if(view && !document.getElementById(key)) {
        const url=new URL(location.href);
        url.searchParams.set("view",view);
        router.replace(url.pathname+url.search+url.hash);
      }
    }
    if (!params.has("message") && !params.has("error")) return;
    const key = "admin-return:" + location.pathname;
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    sessionStorage.removeItem(key);
    const query = new URLSearchParams(saved);
    const expires = Number(query.get("expires"));
    if (expires < Date.now()) return;
    query.delete("expires");
    params.forEach((value, key) => {if(key!=="view" || !query.has(key))query.set(key,value);});
    const target = location.pathname + "?" + query + location.hash;
    if (target !== location.pathname + location.search + location.hash)
      router.replace(target, { scroll: false });
  }, [params, router,current]);

  function beforeSubmit(event: React.FormEvent<HTMLElement>) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.getAttribute("method")?.toLowerCase() === "get" || (form.getAttribute("action")??"").startsWith("/")) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(form, button);
    const message =
      (["rejected", "ineligible"].includes(String(data.get("status")))
        ? "Reject this record and send the feedback to the student?"
        : undefined) ??
      (data.get("operationalStatus") === "inactive"
        ? "Mark these rooms inactive? They will no longer be available for new bookings."
        : "");
    if (message && !window.confirm(message)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const query = new URLSearchParams(location.search);
    for (const key of ["message", "error", "feedbackSection"]) query.delete(key);
    if (query.size) {
      query.set("expires", String(Date.now() + 120000));
      sessionStorage.setItem("admin-return:" + location.pathname, query.toString());
    }
  }
  const drawer = useRef<HTMLDialogElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const view = params.get("view");
  const active = current === "inventory" && (view === "sessions" || view === "institutions")
    ? view : current === "clients" ? "landlords" :
    current === "payments" ? path.endsWith("/reports") ? "finance-reports"
      : path.endsWith("/ledger") ? "ledger" :
        view === "cancellations" || params.has("table.cancellation-requests.record") ? "cancellations" : "payments"
      : current;
  const section = groups.flatMap((group) => [...group.items]).find((item) => item.section === active);

  useEffect(() => {
    document.querySelector(".admin-sidebar [aria-current=page]")?.scrollIntoView({ block: "nearest" });
    const desktop = window.matchMedia("(min-width: 1080px)");
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [active]);

  function sidebar(mobile = false) {
    const close = mobile ? () => drawer.current?.close() : undefined;

    return (
      <>
        <div className="admin-brand">
          <Link href={staffHome(role)} onClick={close}>
            <span className="admin-brand-mark">
              <Icon name="brand" />
            </span>
            <span className="min-w-0">
              <span className="block truncate">De Crown Cottage</span>
              <small>Agency · {roleLabels[role]}</small>
            </span>
          </Link>
          {mobile ? (
            <button type="button" className="admin-close" aria-label="Close navigation" onClick={close}>
              <Icon name="close" />
            </button>
          ) : null}
        </div>

        <nav aria-label="Admin navigation" className="admin-side-nav">
          {groups
            .filter((group) => group.items.some((item) => canAccess(role, item.href)))
            .map((group) => (
              <div key={group.label} className="admin-nav-group">
                <p>{group.label}</p>
                {group.items
                  .filter((item) => canAccess(role, item.href))
                  .map((item) => (
                    <Link
                      key={item.section}
                      href={item.href}
                      onClick={close}
                      aria-current={active === item.section ? "page" : undefined}
                    >
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  ))}
              </div>
            ))}
        </nav>
        <div className="admin-sidebar-footer">
          <form action={adminSignOut} className="admin-sign-out">
            <ActionSubmitButton pendingText="Signing out…" className="admin-sign-out-button">
              <Icon name="exit" /> Sign out
            </ActionSubmitButton>
          </form>
        </div>
      </>
    );
  }

  return (
    <div className="admin-workspace">
      <a className="admin-skip" href="#admin-content">
        Skip to content
      </a>
      <aside className="admin-sidebar">{sidebar()}</aside>
      <div className="admin-frame">
        <header className="admin-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuTrigger}
              type="button"
              className="admin-menu"
              aria-label="Open navigation"
              aria-haspopup="dialog"
              onClick={() => drawer.current?.showModal()}
            >
              <Icon name="menu" />
            </button>
            <div className="admin-breadcrumb">
              <Link href={staffHome(role)}>Admin</Link>
              <span aria-hidden="true">/</span>
              <span>{current==="activity"?"Audit & Activity":section?.label}</span>
            </div>
          </div>
          <span className="agency-utilities"><span className="agency-role">{role}</span><Link href="/admin/notifications" aria-label="Notifications" className="admin-public"><Icon name="bell" /></Link>
          <Link href="/" aria-label="Public site" className="admin-public">
            <span>Public site</span>
            <Icon name="external" />
          </Link>
          </span>
        </header>
        <main onSubmitCapture={beforeSubmit} id="admin-content" tabIndex={-1}>
          {children}
        </main>
      </div>
      <dialog
        ref={drawer}
        className="admin-drawer"
        aria-label="Admin navigation"
        onClose={() => menuTrigger.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        <div className="admin-drawer-content">{sidebar(true)}</div>
      </dialog>
    </div>
  );
}
