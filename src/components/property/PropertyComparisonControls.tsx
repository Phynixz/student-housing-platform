"use client";

import Link from "next/link";
import { useSyncExternalStore, useState } from "react";

import type { PropertyFee, StudentProperty } from "@/types/property";

const STORAGE_KEY = "dcc_property_comparison_v1";
const CHANGE_EVENT = "dcc-property-comparison-change";
const STORAGE_UNAVAILABLE = "__storage_unavailable__";
const MAX_COMPARISON_PROPERTIES = 3;

function ScaleIcon({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M12 3v17M5 7h14M8 21h8M5 7l-3 6h6L5 7Zm14 0-3 6h6l-3-6Z" />
    </svg>
  );
}

function CloseIcon({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m18 6-12 12M6 6l12 12" />
    </svg>
  );
}

interface ComparedRoomType {
  name: string;
  annualRent: number;
  fees: PropertyFee[];
}

interface ComparedProperty {
  id: string;
  slug: string;
  name: string;
  university: string;
  area: string;
  distanceFromCampus: string;
  roomTypes: ComparedRoomType[];
  facilities: string[];
}

type ComparisonState =
  | { status: "loading"; properties: [] }
  | { status: "error"; properties: []; message: string }
  | { status: "ready"; properties: ComparedProperty[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isComparedProperty(value: unknown): value is ComparedProperty {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.slug !== "string" ||
    typeof value.name !== "string" ||
    typeof value.university !== "string" ||
    typeof value.area !== "string" ||
    typeof value.distanceFromCampus !== "string" ||
    !Array.isArray(value.roomTypes) ||
    !Array.isArray(value.facilities)
  ) {
    return false;
  }

  const validRoomTypes = value.roomTypes.every(
    (room) =>
      isRecord(room) &&
      typeof room.name === "string" &&
      typeof room.annualRent === "number" &&
      Array.isArray(room.fees) &&
      room.fees.every(
        (fee) =>
          isRecord(fee) &&
          typeof fee.label === "string" &&
          typeof fee.amount === "number" &&
          typeof fee.required === "boolean",
      ),
  );

  return (
    validRoomTypes &&
    value.facilities.every((facility) => typeof facility === "string")
  );
}

function subscribe(onChange: () => void) {
  const handleChange = () => onChange();
  window.addEventListener("storage", handleChange);
  window.addEventListener(CHANGE_EVENT, handleChange);

  return () => {
    window.removeEventListener("storage", handleChange);
    window.removeEventListener(CHANGE_EVENT, handleChange);
  };
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch (error) {
    if (error instanceof DOMException) {
      return STORAGE_UNAVAILABLE;
    }
    throw error;
  }
}

function getServerSnapshot() {
  return null;
}

function parseComparisonState(raw: string | null): ComparisonState {
  if (raw === null) {
    return { status: "loading", properties: [] };
  }
  if (raw === STORAGE_UNAVAILABLE) {
    return {
      status: "error",
      properties: [],
      message: "Comparison storage is unavailable in this browser.",
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        status: "error",
        properties: [],
        message: "Saved comparison data could not be read. Clear browser storage to start again.",
      };
    }
    throw error;
  }

  if (!Array.isArray(parsed) || !parsed.every(isComparedProperty)) {
    return {
      status: "error",
      properties: [],
      message: "Saved comparison data could not be read. Clear browser storage to start again.",
    };
  }

  return {
    status: "ready",
    properties: parsed.slice(-MAX_COMPARISON_PROPERTIES),
  };
}

function useComparisonState() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  return parseComparisonState(snapshot);
}

function toComparedProperty(property: StudentProperty): ComparedProperty {
  return {
    id: property.id,
    slug: property.slug,
    name: property.name,
    university: property.university,
    area: property.area,
    distanceFromCampus: property.distanceFromCampus,
    roomTypes: property.roomTypes.map((room) => ({
      name: room.name,
      annualRent: room.annualRent,
      fees: room.fees,
    })),
    facilities: property.facilities,
  };
}

function writeComparison(properties: ComparedProperty[]) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(properties.slice(-MAX_COMPARISON_PROPERTIES)),
    );
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return { ok: true as const };
  } catch (error) {
    if (error instanceof DOMException) {
      return {
        ok: false as const,
        message: "Your comparison could not be saved in this browser.",
      };
    }
    throw error;
  }
}

function toggleComparedProperty(
  property: StudentProperty,
  current: ComparedProperty[],
) {
  const snapshot = toComparedProperty(property);
  const existingIndex = current.findIndex((item) => item.id === snapshot.id);

  if (existingIndex >= 0) {
    const result = writeComparison(
      current.filter((item) => item.id !== snapshot.id),
    );
    return result.ok
      ? { ok: true as const, message: `${property.name} removed from comparison.` }
      : result;
  }

  const replaced = current.length === MAX_COMPARISON_PROPERTIES ? current[0] : null;
  const next = [...current.filter((item) => item.id !== replaced?.id), snapshot];
  const result = writeComparison(next);

  if (!result.ok) {
    return result;
  }

  return {
    ok: true as const,
    message: replaced
      ? `${replaced.name} was replaced to keep the comparison to three homes.`
      : `${property.name} added to comparison.`,
  };
}

function removeComparedProperty(propertyId: string) {
  const currentState = parseComparisonState(getSnapshot());
  if (currentState.status !== "ready") {
    return currentState.status === "error"
      ? { ok: false as const, message: currentState.message }
      : { ok: false as const, message: "Comparison is still loading." };
  }

  return writeComparison(
    currentState.properties.filter((property) => property.id !== propertyId),
  );
}

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export function ComparePropertyButton({
  property,
  presentation = "icon",
}: {
  property: StudentProperty;
  presentation?: "icon" | "label";
}) {
  const comparison = useComparisonState();
  const [message, setMessage] = useState("");
  const selected =
    comparison.status === "ready" &&
    comparison.properties.some((item) => item.id === property.id);
  const disabled = comparison.status === "error";
  const buttonStyle = selected
    ? "border-[#102a56] bg-[#102a56] text-white hover:bg-[#1a3a70]"
    : presentation === "icon"
      ? "border-white/80 bg-white/95 text-[#102a56] hover:bg-[#f1e9dc]"
      : "border-[var(--border)] bg-white text-[#102a56] hover:bg-[var(--cream)]";

  function handleToggle() {
    const current = parseComparisonState(getSnapshot());
    if (current.status !== "ready") {
      if (current.status === "error") {
        setMessage(current.message);
      }
      return;
    }
    const result = toggleComparedProperty(property, current.properties);
    setMessage(result.message);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={
          selected
            ? `Remove ${property.name} from comparison`
            : `Compare ${property.name}`
        }
        title={selected ? "In comparison" : "Compare"}
        className={[
          presentation === "icon"
            ? "inline-flex size-11 items-center justify-center rounded-full border shadow-sm"
            : "inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold",
          buttonStyle,
          "transition disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]",
        ].join(" ")}
      >
        <ScaleIcon className="size-4" />
        {presentation === "label" ? (
          <span>{selected ? "In Compare" : "Compare"}</span>
        ) : null}
      </button>
      {message ? (
        <span
          role="status"
          className="absolute right-0 top-full z-30 mt-2 w-56 rounded-md border border-[var(--border)] bg-white p-2 text-xs leading-5 text-[var(--forest)] shadow-lg"
        >
          {message}
        </span>
      ) : comparison.status === "error" ? (
        <span
          role="alert"
          className="absolute right-0 top-full z-30 mt-2 w-56 rounded-md border border-red-200 bg-white p-2 text-xs leading-5 text-red-700 shadow-lg"
        >
          {comparison.message}
        </span>
      ) : null}
    </div>
  );
}

export function PropertyComparisonTray() {
  const comparison = useComparisonState();
  if (comparison.status !== "ready" || comparison.properties.length === 0) {
    return null;
  }

  return (
    <div className="comparison-tray fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-[60] mx-auto flex max-w-xl items-center justify-between gap-2 rounded-lg border border-white/20 bg-[var(--midnight)] px-2.5 py-2 text-white shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[min(29rem,calc(100vw-3rem))] sm:gap-4 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <ScaleIcon className="size-5 shrink-0 text-[#f2b36f]" />
        <p className="text-sm font-semibold leading-snug">
          {comparison.properties.length} of {MAX_COMPARISON_PROPERTIES} homes selected
        </p>
      </div>
      <Link
        href="/compare"
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-white px-2.5 sm:px-4 text-sm font-bold text-[#102a56] transition hover:bg-[#f1e9dc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8622c]"
      >
        Compare homes
      </Link>
    </div>
  );
}

export function ComparedProperties() {
  const comparison = useComparisonState();
  const [message, setMessage] = useState("");

  if (comparison.status === "loading") {
    return (
      <p role="status" className="mt-6 text-sm text-[var(--muted)]">
        Loading your comparison…
      </p>
    );
  }

  if (comparison.status === "error") {
    return (
      <p role="alert" className="mt-6 border border-red-200 bg-white p-4 text-sm text-red-700">
        {comparison.message}
      </p>
    );
  }

  if (comparison.properties.length === 0) {
    return (
      <section className="mt-8 border-y border-dashed border-[var(--border)] bg-white px-5 py-10 text-center">
        <h2 className="font-serif text-2xl font-medium text-[var(--forest)]">
          Choose homes to compare.
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--muted)]">
          Use the Compare control on a published residence. You can compare up
          to three homes side by side.
        </p>
        <Link
          href="/explore"
          className="mt-5 inline-flex min-h-10 items-center bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white"
        >
          Explore residences
        </Link>
      </section>
    );
  }

  const properties = comparison.properties;

  function remove(propertyId: string) {
    const result = removeComparedProperty(propertyId);
    setMessage(result.ok ? "Residence removed from comparison." : result.message);
  }

  return (
    <section className="mt-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-medium text-[var(--forest)]">Selected residences</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--muted)]">Open a residence to check its current price and session availability.</p>
        </div>
        <Link
          href="/explore"
          className="text-sm font-semibold text-[var(--forest)] underline decoration-[var(--gold)] decoration-2 underline-offset-4"
        >
          Add another home
        </Link>
      </div>

      {message ? (
        <p role="status" className="mb-3 text-xs text-[var(--muted)]">
          {message}
        </p>
      ) : null}

      <div tabIndex={0} role="region" aria-label="Residence comparison table" className="overflow-x-auto rounded-xl border border-[var(--border)] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]">
        <table className="w-full min-w-[26rem] text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--cream)]">
              <th scope="col" className="w-32 p-3 text-xs sm:w-40 sm:p-4 font-semibold text-[var(--muted)]">
                Feature
              </th>
              {properties.map((property) => (
                <th scope="col" key={property.id} className="min-w-40 p-3 sm:min-w-48 sm:p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/properties/${property.slug}`}
                      className="font-serif text-base font-semibold text-[var(--forest)] underline-offset-4 hover:underline"
                    >
                      {property.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(property.id)}
                      aria-label={`Remove ${property.name} from comparison`}
                      className="inline-flex size-11 shrink-0 items-center justify-center text-[var(--muted)] hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-[#e8622c]"
                    >
                      <CloseIcon className="size-4" />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] text-xs">
            <tr>
              <th scope="row" className="p-4 font-semibold text-[var(--muted)]">
                Area & distance
              </th>
              {properties.map((property) => (
                <td key={property.id} className="p-4 leading-5 text-[var(--forest)]">
                  {property.area}
                  {property.distanceFromCampus !== "Distance not provided"
                    ? ` · ${property.distanceFromCampus}`
                    : ""}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-semibold text-[var(--muted)]">
                Room types & annual rent
              </th>
              {properties.map((property) => (
                <td key={property.id} className="p-4">
                  {property.roomTypes.length > 0 ? (
                    <ul className="space-y-2">
                      {property.roomTypes.map((room) => (
                        <li key={`${property.id}-${room.name}`} className="text-[var(--forest)]">
                          <span className="font-semibold capitalize">{room.name}</span>
                          <span className="block mt-0.5 tabular-nums text-[var(--muted)]">
                            {currencyFormatter.format(room.annualRent)} / year
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[var(--muted)]">Not provided</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-semibold text-[var(--muted)]">
                Required annual total from
              </th>
              {properties.map((property) => {
                const lowestTotal = property.roomTypes.length
                  ? Math.min(
                      ...property.roomTypes.map(
                        (room) =>
                          room.annualRent +
                          room.fees
                            .slice(1)
                            .filter((fee) => fee.required)
                            .reduce((total, fee) => total + fee.amount, 0),
                      ),
                    )
                  : null;

                return (
                  <td key={property.id} className="p-4 font-semibold tabular-nums text-[var(--forest)]">
                    {lowestTotal === null
                      ? "Not provided"
                      : currencyFormatter.format(lowestTotal)}
                  </td>
                );
              })}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-semibold text-[var(--muted)]">
                Residence facilities
              </th>
              {properties.map((property) => (
                <td key={property.id} className="p-4 leading-5 text-[var(--forest)]">
                  {property.facilities.length > 0
                    ? property.facilities.join(", ")
                    : "Facilities have not been added yet."}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="p-4 font-semibold text-[var(--muted)]">
                Physical rooms
              </th>
              {properties.map((property) => (
                <td key={property.id} className="p-4">
                  <Link
                    href={`/properties/${property.slug}#physical-rooms`}
                    className="font-semibold text-[var(--emerald)] underline underline-offset-4"
                  >
                    View verified rooms
                  </Link>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
        Property details are captured from published listings. Physical-room
        availability and room-specific features are verified after choosing an
        academic session.
      </p>
    </section>
  );
}
