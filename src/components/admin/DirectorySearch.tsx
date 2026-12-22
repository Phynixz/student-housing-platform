import Link from "next/link";

type Results = { page: number; q: string; state: string; more: boolean };
export default function DirectorySearch({
  results,
  label,
  states,
  students = false,
  path,
}: {
  results: Results;
  label: string;
  states?: Record<string, string>;
  students?: boolean;
  path?: string;
}) {
  const { q, page, state, more } = results;
  const base = path ?? (states ? "/admin/properties" : "/admin/clients");
  const url = (n: number) =>
    base + "?" + new URLSearchParams({ q, state, page: String(n), tab: students ? "students" : "" });
  return (
    <form action={base} className="my-5 flex flex-wrap items-end gap-3 text-sm">
      {students && <input type="hidden" name="tab" value="students" />}
      <label className="grid min-w-0 basis-56 grow gap-1 font-semibold">
        {label}
        <input
          className="min-w-0 w-full min-h-11 rounded-lg border bg-white p-2"
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
        />
      </label>
      {states && (
        <label className="grid gap-1 font-semibold">
          Publication
          <select className="rounded-lg border bg-white p-2" name="state" defaultValue={state}>
            <option value="">All states</option>
            {Object.entries(states).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="admin-row-action">Search</button>
      <Link className="admin-row-action" href={base + (students ? "?tab=students" : "")}>
        Reset
      </Link>
      {page > 1 && (
        <Link className="admin-row-action" href={url(page - 1)}>
          Previous
        </Link>
      )}
      <span className="py-2">Page {page}</span>
      {more && (
        <Link className="admin-row-action" href={url(page + 1)}>
          Next
        </Link>
      )}
    </form>
  );
}
