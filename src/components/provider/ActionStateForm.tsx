"use client";

import { useActionState, type ReactNode } from "react";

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
}: {
  action: FormStateAction;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, { error: null });

  return (
    <form action={formAction} className={className}>
      {state.error ? (
        <p
          role="alert"
          className="mb-4 border-l-4 border-[var(--portal-red)] bg-[var(--portal-red-soft)] px-4 py-3 text-sm leading-6 text-[var(--portal-red)]"
        >
          {state.error}
        </p>
      ) : null}
      {children}
    </form>
  );
}
