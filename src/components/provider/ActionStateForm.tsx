"use client";

import { useActionState, useState, type FormEvent, type ReactNode } from "react";

export interface FormActionState {
  error: string | null;
}

export type FormStateAction = (
  previousState: FormActionState,
  formData: FormData,
) => Promise<FormActionState>;

export default function ActionStateForm({
  action,
  children,
  className,
  preventPendingPhotoChanges = false,
}: {
  action: FormStateAction;
  children: ReactNode;
  className?: string;
  preventPendingPhotoChanges?: boolean;
}) {
  const [state, formAction] = useActionState(action, { error: null });
  const [photoError, setPhotoError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!preventPendingPhotoChanges) return;
    if (event.currentTarget.querySelector("#property-photos[aria-busy=true]")) {
      event.preventDefault();
      setPhotoError("Wait for the photo changes to finish before continuing.");
      return;
    }
    const selected = event.currentTarget.querySelector<HTMLInputElement>(
      "#property-photos input[type=file]",
    )?.files;
    if (selected?.length) {
      event.preventDefault();
      setPhotoError("Upload the selected photos or clear the selection before continuing.");
      return;
    }
    setPhotoError("");
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} className={className}>
      {photoError || state.error ? (
        <p
          role="alert"
          className="mb-4 border-l-4 border-[var(--portal-red)] bg-[var(--portal-red-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-red)]"
        >
          {photoError || state.error}
        </p>
      ) : null}
      {children}
    </form>
  );
}
