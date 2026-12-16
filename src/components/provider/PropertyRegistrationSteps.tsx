"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";

import type { FormStateAction } from "@/components/provider/ActionStateForm";

const stages = ["Basics", "Location", "Amenities", "Rooms and rent", "Photos", "Review and send"];

function invalidField(panel: HTMLElement | null | undefined) {
  return Array.from(panel?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea") ?? [])
    .find((field) => field.willValidate && !field.validity.valid);
}

export default function PropertyRegistrationSteps({
  action,
  steps,
  startAt = 0,
  fields,
  actions,
}: {
  action: FormStateAction;
  steps: { title: string; description?: string; content: ReactNode }[];
  startAt?: number;
  fields?: ReactNode;
  actions: ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [state, formAction, pending] = useActionState(action, { error: null });
  const [stepError, setStepError] = useState("");
  const panels = useRef<Array<HTMLElement | null>>([]);
  const last = steps.length - 1;
  const current = startAt + step;

  function moveTo(index: number, invalid?: HTMLElement) {
    setStepError("");
    setStep(index);
    requestAnimationFrame(() => {
      if (invalid instanceof HTMLInputElement || invalid instanceof HTMLSelectElement || invalid instanceof HTMLTextAreaElement) {
        const collapsed = invalid.closest("details");
        if (collapsed) collapsed.open = true;
        invalid.reportValidity();
      } else {
        panels.current[index]?.querySelector("h2")?.focus();
      }
    });
  }

  function advance() {
    const panel = panels.current[step];
    if (panel?.querySelector("[aria-busy=true]")) {
      setStepError("Wait for the photos to finish uploading before continuing.");
      return;
    }
    const selectedFiles = panel?.querySelector<HTMLInputElement>("input[type=file]")?.files;
    if (selectedFiles?.length) {
      setStepError("Upload the selected photos or clear the selection before continuing.");
      return;
    }
    const invalid = invalidField(panel);
    if (invalid) moveTo(step, invalid);
    else moveTo(step + 1);
  }

  function validateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (step !== last) {
      advance();
      return;
    }
    for (let index = 0; index < steps.length; index++) {
      const invalid = invalidField(panels.current[index]);
      if (invalid) {
        moveTo(index, invalid);
        return;
      }
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const payload = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(payload));
  }

  return (
    <form aria-busy={pending} action={formAction} noValidate onSubmit={validateSubmit} className="rounded-xl border border-[var(--portal-line)] bg-white">
      {fields}
      <div className="rounded-t-xl border-b border-[var(--portal-line)] bg-[var(--portal-paper)] px-4 py-4 sm:px-6">
        <p className="text-sm font-semibold text-[var(--portal-navy)]">Step {current + 1} of {stages.length}</p>
        <ol aria-label="Registration progress" className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 min-[360px]:grid-cols-3 sm:grid-cols-6">
          {stages.map((label, index) => (
            <li key={label} aria-current={index === current ? "step" : undefined} className={
              "border-t-2 pt-1.5 text-xs leading-4 " +
              (index === current ? "border-[var(--portal-orange)] font-semibold text-[var(--portal-navy)]" :
                index < current ? "border-[var(--portal-navy)] text-[var(--portal-muted)]" : "border-[var(--portal-line)] text-[var(--portal-muted)]")
            }>
              {label}
            </li>
          ))}
        </ol>
      </div>
      <div className="p-4 sm:p-6">
        {pending ? <p role="status" className="mb-3 text-sm text-[var(--portal-muted)]">Saving your changes…</p> : null}
        {state.error || stepError ? <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-900">{stepError || state.error}</p> : null}
        {steps.map(({ title, description, content }, index) => (
          <section key={title} hidden={step !== index} ref={(element) => { panels.current[index] = element; }} className="space-y-4">
            <div>
              <h2 tabIndex={-1} className="font-serif text-2xl font-semibold text-[var(--portal-navy)]">{title}</h2>
              {description ? <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">{description}</p> : null}
            </div>
            {content}
          </section>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--portal-line)] px-4 py-4 sm:px-6">
        {step > 0 ? <button type="button" disabled={pending} onClick={() => moveTo(step - 1)} className="min-h-11 rounded-lg border border-[var(--portal-line)] px-4 text-sm font-semibold text-[var(--portal-navy)]">Back</button> : <span />}
        {step === last ? <fieldset disabled={pending}>{actions}</fieldset> : (
          <button type="button" onClick={advance} className="min-h-11 rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white hover:bg-[var(--portal-blue)]">
            Continue to {stages[current + 1].toLowerCase()}
          </button>
        )}
      </div>
    </form>
  );
}
