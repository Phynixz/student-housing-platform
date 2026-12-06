"use client";

import { useActionState } from "react";

import { recoverRoomHold } from "@/app/book/actions";
import { holdRequestStorageKey } from "@/lib/booking/hold-request-key";

export default function RecoverRoomHold({ roomId, sessionId }: { roomId: string; sessionId: string }) {
  const [state, action, pending] = useActionState(
    async (previous: { error: string }, formData: FormData) => {
      try {
        formData.set("idempotencyKey", sessionStorage.getItem(holdRequestStorageKey(roomId, sessionId)) ?? "");
      } catch {
        return { error: "This browser cannot read the previous request. Enable session storage and try again." };
      }
      return recoverRoomHold(previous, formData);
    },
    { error: "" },
  );
  return (
    <form action={action} className="mb-5">
      <input type="hidden" name="physicalRoomId" value={roomId} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <button disabled={pending} className="text-sm font-semibold text-[var(--emerald)] underline">
        {pending ? "Checking previous request…" : "Recover a previous hold request from this tab"}
      </button>
      {state.error ? <p role="alert" className="mt-2 text-sm text-red-700">{state.error}</p> : null}
    </form>
  );
}
