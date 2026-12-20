import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
export type Reply = { id: string; sender: string; message: string; created_at: string };

export default function SupportThread({
  id,
  replies,
  action,
}: {
  id: string;
  replies: Reply[];
  action?: (form: FormData) => Promise<void>;
}) {
  return (
    <div className="mt-4 grid gap-3 text-sm">
      {replies.map((reply) => (
        <div key={reply.id} className="rounded-lg bg-[var(--paper)] p-3">
          <strong>{reply.sender === "agency" ? "Agency" : "Customer"}</strong> ·{" "}
          {new Date(reply.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}
          <p className="whitespace-pre-wrap break-words">{reply.message}</p>
        </div>
      ))}
      {action && (
        <form action={action} className="grid gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="action" value="reply" />
          <label>
            Reply in this conversation
            <textarea
              className="mt-1 w-full rounded border bg-white p-2"
              name="message"
              maxLength={2000}
              required
            />
          </label>
          <ActionSubmitButton
            className="justify-self-start rounded bg-[var(--forest)] px-3 py-2 text-white"
            pendingText="Sending..."
          >
            Send reply
          </ActionSubmitButton>
        </form>
      )}
    </div>
  );
}
