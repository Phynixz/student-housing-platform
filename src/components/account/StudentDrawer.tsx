"use client";

import { useRef, type ReactNode } from "react";

export default function StudentDrawer({ children }: { children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null);
  return (
    <div className="student-menu">
      <button type="button" aria-label="Open student navigation" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M3 5h18M3 12h18M3 19h13" />
        </svg>
      </button>
      <dialog ref={drawer} aria-label="Student navigation" onClick={(event) => {
        if (event.target === event.currentTarget || (event.target as Element).closest("a")) drawer.current?.close();
      }}>
        <div className="student-rail">
          <button type="button" aria-label="Close student navigation" onClick={() => drawer.current?.close()}>×</button>
          {children}
        </div>
      </dialog>
    </div>
  );
}
