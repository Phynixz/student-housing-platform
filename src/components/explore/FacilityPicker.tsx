"use client";

import { useId, useRef, useState } from "react";

export type FacilityOption = { label: string; selected: boolean };

export default function FacilityPicker({ facilities }: { facilities: FacilityOption[] }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(() => new Set(
    facilities.filter((facility) => facility.selected).map(({ label }) => label),
  ));
  const query = search.trim().toLocaleLowerCase();
  const matches = new Set(facilities.filter(({ label }) => label.toLocaleLowerCase().includes(query)).map(({ label }) => label));

  function toggleFacility(label: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(label);
      else next.delete(label);
      return next;
    });
  }

  return (
    <div className="mt-3">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-controls={id}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--dc-line)] bg-white px-3 text-left text-sm hover:bg-[var(--dc-mist)]"
        onClick={() => {
          dialog.current?.showModal();
          heading.current?.focus();
        }}
      >
        <span className="font-semibold">Facilities</span>
        <span className="flex items-center gap-2 text-xs text-[var(--muted)]">
          {selected.size ? `${selected.size} selected` : "Any"}
          <span aria-hidden="true" className="text-lg leading-none">›</span>
        </span>
      </button>

      <dialog
        ref={dialog}
        id={id}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-help`}
        onClose={() => {
          setSearch("");
          trigger.current?.focus();
        }}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border border-[var(--dc-line)] bg-white text-[var(--ink)] shadow-2xl backdrop:bg-[var(--midnight)]/50 open:flex sm:inset-0 sm:m-auto sm:max-w-[34rem] sm:rounded-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-6">
          <div>
            <h2 ref={heading} id={`${id}-title`} tabIndex={-1} className="font-serif text-2xl focus:outline-none">Choose facilities</h2>
            <p id={`${id}-help`} className="mt-1 text-sm text-[var(--muted)]">Homes must have every selected facility.</p>
          </div>
          <button type="button" aria-label="Close facilities" onClick={() => dialog.current?.close()} className="size-11 shrink-0 rounded-md text-xl leading-none hover:bg-[var(--cream)]">×</button>
        </header>

        <div className="shrink-0 border-b border-[var(--dc-line)] px-4 pb-3 sm:px-6">
          <input
            type="search"
            aria-label="Search facilities"
            placeholder="Search facilities"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
            className="dc-field"
          />
        </div>

        <fieldset className="max-h-[min(18rem,46dvh)] min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
          <legend className="sr-only">Facilities</legend>
          {matches.size === 0 ? <p role="status" className="py-3 text-sm text-[var(--muted)]">No facilities match your search.</p> : null}
          <div className="grid gap-1 min-[400px]:grid-cols-2">
            {facilities.map(({ label }) => (
              <div key={label} hidden={!matches.has(label)}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-[var(--cream)] has-checked:bg-[var(--dc-mist)]">
                  <input
                    type="checkbox"
                    name="facility"
                    value={label}
                    checked={selected.has(label)}
                    onChange={(event) => toggleFacility(label, event.currentTarget.checked)}
                    className="size-4 shrink-0 accent-[var(--dc-action)]"
                  />
                  <span>{label}</span>
                </label>
              </div>
            ))}
          </div>
        </fieldset>

        <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--dc-line)] px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <span aria-live="polite" className="mr-auto text-sm text-[var(--muted)]">{selected.size} selected</span>
          {selected.size > 0 ? (
            <button type="button" onClick={() => setSelected(new Set())} className="min-h-11 px-2 text-sm font-semibold text-[var(--dc-action)] underline underline-offset-4">Clear</button>
          ) : null}
          <button type="button" onClick={() => dialog.current?.close()} className="dc-button">Done</button>
        </footer>
      </dialog>
    </div>
  );
}
