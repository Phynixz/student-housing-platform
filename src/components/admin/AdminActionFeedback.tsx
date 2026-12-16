export default function AdminActionFeedback({
  message,
  error,
}: {
  message?: string;
  error?: string;
}) {
  if (!message && !error) return null;

  return (
    <div id="action-feedback" className="my-4 space-y-2">
      {message ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-950">
          {error}
        </p>
      ) : null}
    </div>
  );
}
