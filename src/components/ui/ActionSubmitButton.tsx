"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

interface ActionSubmitButtonProps {
  children: ReactNode;
  pendingText: string;
  className: string;
  confirmMessage?: string;
  disabled?: boolean;
  name?: string;
  value?: string;
}

export default function ActionSubmitButton({
  children,
  pendingText,
  className,
  confirmMessage,
  disabled = false,
  name,
  value,
}: ActionSubmitButtonProps) {
  const { pending, data } = useFormStatus();
  const submitting = pending && (!name || value === undefined || data?.get(name) === value);

  return (
    <button
      type="submit"
      onClick={
        confirmMessage
          ? (event) => {
              if (!window.confirm(confirmMessage)) event.preventDefault();
            }
          : undefined
      }
      disabled={pending || disabled}
      name={name}
      value={value}
      aria-busy={submitting || undefined}
      className={`${className} disabled:cursor-wait disabled:opacity-70`}
    >
      {submitting ? (
        <span className="inline-flex items-center gap-2" role="status">
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
          />
          {pendingText}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
