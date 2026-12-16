"use client";

import { useActionState } from "react";

import {
  toggleSavedProperty,
  type SavePropertyState,
} from "@/app/properties/save-actions";

interface SavePropertyButtonProps {
  propertyId: string;
  propertySlug: string;
  propertyName: string;
  initiallySaved: boolean;
  variant?: "dark" | "light";
  presentation?: "label" | "compact" | "icon";
}

export default function SavePropertyButton({
  propertyId,
  propertySlug,
  propertyName,
  initiallySaved,
  variant = "dark",
  presentation = "label",
}: SavePropertyButtonProps) {
  const initialState: SavePropertyState = {
    saved: initiallySaved,
    message: "",
    status: "idle",
  };

  const [state, formAction, isPending] = useActionState(
    toggleSavedProperty,
    initialState,
  );

  const buttonStyle =
    presentation === "icon"
      ? state.saved
        ? "border-[#102a56] bg-[#102a56] text-white hover:bg-[#1a3a70]"
        : "border-white/80 bg-white/95 text-[#102a56] hover:bg-[#f1e9dc]"
      : state.saved
        ? variant === "light"
          ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
          : "border-white/30 bg-white text-[var(--forest)]"
        : variant === "light"
          ? "border-[var(--border)] bg-white text-[var(--forest)] hover:bg-[var(--cream)]"
          : "border-white/30 bg-white/10 text-white hover:bg-white/20";

  const messageStyle =
    state.status === "error"
      ? variant === "light"
        ? "text-red-700"
        : "text-red-200"
      : variant === "light"
        ? "text-[var(--muted)]"
        : "text-white/70";

  return (
    <div className={presentation === "icon" ? "relative" : undefined}>
      <form action={formAction}>
        <input type="hidden" name="propertyId" value={propertyId} />
        <input type="hidden" name="propertySlug" value={propertySlug} />
        <input type="hidden" name="intent" value={state.saved ? "remove" : "save"} />

        <button
          type="submit"
          disabled={isPending}
          aria-pressed={state.saved}
          aria-busy={isPending}
          aria-label={
            state.saved
              ? `Remove ${propertyName} from saved homes`
              : `Save ${propertyName}`
          }
          className={[
            presentation === "icon"
              ? "inline-flex size-11 items-center justify-center rounded-full border shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
              : presentation === "compact"
                ? "inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
                : "rounded-xl border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
            buttonStyle,
          ].join(" ")}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill={state.saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
          >
            <path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.75L6 21z" />
          </svg>
          {presentation !== "icon"
            ? isPending
              ? state.saved
                ? "Removing…"
                : "Saving…"
              : state.saved
                ? "Saved"
                : "Save property"
            : null}
        </button>
      </form>

      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={[
            presentation === "icon"
              ? "absolute right-0 top-full z-30 mt-2 w-52 rounded-md border border-[var(--border)] bg-white p-2 text-xs leading-5 text-[var(--forest)] shadow-lg"
              : "mt-2 text-xs leading-5",
            presentation === "icon" ? "" : messageStyle,
          ].join(" ")}
        >
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
