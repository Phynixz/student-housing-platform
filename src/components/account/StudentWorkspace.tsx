import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import StudentDrawer from "./StudentDrawer";

const groups = [
  { name: "Student home", items: [
    ["overview", "/account", "Overview", "M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z"],
    ["notifications", "/notifications", "Notifications", "M5 10a7 7 0 1 1 14 0c0 5 2 7 2 7H3s2-2 2-7ZM10 20q2 2 4 0"],
    ["profile", "/account/profile", "Profile", "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0"],
  ] },
  { name: "Accommodation", items: [
    ["bookings", "/account/bookings", "My bookings", "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h3m2 3h3"],
    ["stays", "/account/stays", "My stays", "M3 11 12 3l9 8M5 9v12h14V9M10 21v-7h4v7"],
    ["payments", "/account/payments", "Payment history", "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4"],
    ["cancellations", "/account/cancellations", "Cancellations", "M8 8 4 12l4 4M5 12h11a4 4 0 1 0 0-8h-4M14 16l5 5m0-5-5 5"],
  ] },
  { name: "House hunting", items: [
    ["compare", "/account/compare", "Saved homes", "M6 3h12v18l-6-4-6 4z"],
    ["inspections", "/account/inspections", "Inspections", "M19 10c0 6-7 12-7 12S5 16 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z"],
    ["application", "/account/application", "Applications", "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4"],
  ] },
] as const;

export type WorkspaceSection = typeof groups[number]["items"][number][0];

function Rail({ active }: { active: WorkspaceSection }) {
  return (
    <>
      <Link className="student-brand" href="/">De Crown Cottage</Link>
      <nav aria-label="Student dashboard sections">
        {groups.map(({name, items}) => (
          <div key={name}>
            <p>{name}</p>
            {items.map(([id, href, label, path]) => (
              <Link key={id} href={href} aria-current={id === active ? "page" : undefined}>
                <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
                {label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="student-tools">
        <Link href="/support">Help &amp; support</Link>
        <form action={signOut}><button type="submit">Sign out</button></form>
      </div>
    </>
  );
}

export default function StudentWorkspace({ active, name, children }: {
  active: WorkspaceSection;
  name: string;
  children: ReactNode;
}) {
  const title = groups.flatMap(g => [...g.items]).find(([id]) => id === active)?.[2];
  return (
    <div className="tenant-workspace student-shell min-h-screen">
      <a className="skip-to-content" href="#student-content">Skip to content</a>
      <aside className="student-rail"><Rail active={active} /></aside>
      <header className="student-bar">
        <StudentDrawer><Rail active={active} /></StudentDrawer>
        <span>Student portal</span>
        <Link className="student-explore" href="/explore">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
          </svg>
          Explore<span> homes</span>
        </Link>
        <Link className="student-identity" href="/account/profile" aria-label={"Open profile for " + name}>
          <span>{name.trim().split(/\s+/).slice(0,2).map(n => n[0]).join("").toUpperCase()}</span>
          <strong>{name}</strong>
        </Link>
      </header>
      <main id="student-content" tabIndex={-1}>
        {active !== "overview" && <h1 className="student-title">{title}</h1>}
        {children}
      </main>
    </div>
  );
}
