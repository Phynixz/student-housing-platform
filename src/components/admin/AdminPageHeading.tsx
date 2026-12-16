import Link from "next/link";
import type { ReactNode } from "react";

interface Shortcut {
  href: string;
  label: string;
  count?: number | string;
}

export default function AdminPageHeading({
  title,
  children,
  shortcuts,
}: {
  title: string;
  children: ReactNode;
  shortcuts?: Shortcut[];
}) {
  return (
    <header className="admin-page-heading">
      <h1>{title}</h1>
      <p>{children}</p>
      {shortcuts?.length ? (
        <nav aria-label="On this page" className="admin-shortcuts">
          {shortcuts.map(({ href, label, count }) => (
            <Link key={href} href={href}>
              {label}
              {count !== undefined ? <span className="admin-shortcut-count">{count}</span> : null}
              <span aria-hidden="true" className="admin-arrow">↓</span>
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
