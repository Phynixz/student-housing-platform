import Link from "next/link";
import { notFound } from "next/navigation";

export function propertyScope(value?: string) {
  if (!value) return undefined;
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) notFound();
  return value;
}

export default function AdminPropertyScope({
  id,
  reset,
  label,
}: {
  id?: string;
  reset: string;
  label: string;
}) {
  if (!id) return null;
  return (
    <p className="my-4 flex flex-wrap gap-3 text-sm font-semibold">
      {label} filtered by property
      <Link className="underline" href={"/admin/properties?property=" + id}>
        View property
      </Link>
      <Link className="underline" href={reset}>
        Clear property filter
      </Link>
    </p>
  );
}
