"use client";

import { useActionState } from "react";

import { confirmRoomHold } from "@/app/book/actions";
import { holdRequestStorageKey } from "@/lib/booking/hold-request-key";

export default function ConfirmRoomHold({
  roomId,
  sessionId,
}: {
  roomId: string;
  sessionId: string;
}) {
  const [state, action, pending] = useActionState(
    async (previous: { error: string }, formData: FormData) => {
      const storageKey = holdRequestStorageKey(roomId, sessionId);
      let key: string;
      try {
        key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
        sessionStorage.setItem(storageKey, key);
      } catch {
        return { error: "This browser cannot store a safe retry key. Enable session storage and try again." };
      }
      formData.set("idempotencyKey", key);
      return confirmRoomHold(previous, formData);
    },
    { error: "" },
  );

  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="physicalRoomId" value={roomId} />
      {state.error ? (
        <p role="alert" className="mb-3 text-sm text-red-700">{state.error}</p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-xl bg-[#102a56] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1a3a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c] disabled:cursor-not-allowed disabled:opacity-55"
      >
        {pending ? "Holding your room…" : "Hold room and continue to checkout →"}
      </button>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
        We’ll check availability and hold this room for five minutes while you
        review payment. No payment is taken when you select this button.
      </p>
    </form>
  );
}
