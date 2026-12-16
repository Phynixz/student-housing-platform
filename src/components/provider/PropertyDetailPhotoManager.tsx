"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import {
  MAX_PROPERTY_IMAGE_BYTES,
  MAX_PROPERTY_IMAGES,
} from "@/lib/property-images";

interface PropertyDetailPhotoManagerProps {
  propertyId: string;
  submissionId: string;
  initialPaths: string[];
  existingPhotoCount: number;
  readOnly?: boolean;
  uploadOnSelect?: boolean;
}

export default function PropertyDetailPhotoManager({
  propertyId,
  submissionId,
  initialPaths,
  existingPhotoCount,
  readOnly = false,
  uploadOnSelect = false,
}: PropertyDetailPhotoManagerProps) {
  const [paths, setPaths] = useState(initialPaths);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedCount, setSelectedCount] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const remainingSlots = Math.max(
    0,
    MAX_PROPERTY_IMAGES - existingPhotoCount - paths.length,
  );

  async function uploadPhotos() {
    const files = Array.from(inputRef.current?.files ?? []);

    if (files.length === 0) {
      setError("Choose at least one photo to upload.");
      return;
    }

    if (files.length > remainingSlots) {
      setError(`You can add only ${remainingSlots} more photos.`);
      return;
    }

    if (files.some((file) => file.size > MAX_PROPERTY_IMAGE_BYTES)) {
      setError("Each photo must be 4 MB or smaller.");
      return;
    }

    const payload = new FormData();
    payload.set("propertyId", propertyId);
    payload.set("submissionId", submissionId);
    files.forEach((file) => payload.append("files", file));

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/provider/property-detail-photos", {
        method: "POST",
        body: payload,
      });
      const result = (await response.json()) as {
        photos?: Array<{ storagePath: string }>;
        error?: string;
      };

      if (!response.ok || !result.photos?.length) {
        throw new Error(result.error ?? "Photos could not be uploaded.");
      }

      setPaths((current) => [...current, ...result.photos!.map((photo) => photo.storagePath)]);
      setMessage(`${result.photos.length} photo${result.photos.length === 1 ? "" : "s"} added to this draft.`);
      setSelectedCount(0);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Photos could not be uploaded. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto(storagePath: string) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/provider/property-detail-photos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, submissionId, storagePath }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "The photo could not be removed.");
      }

      setPaths((current) => current.filter((path) => path !== storagePath));
      setMessage("Photo removed from this draft. Its private file is retained for agency cleanup.");
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "The photo could not be removed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="property-photos" aria-busy={busy} className="min-w-0 rounded-xl border border-[var(--portal-line)] bg-[var(--portal-paper)] p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[var(--orange-ink)]">
            Property photographs
          </p>
          <h2 className="mt-1 font-serif text-xl font-semibold text-[var(--portal-navy)]">
            {readOnly ? "Submitted photographs" : "Add images to this review"}
          </h2>
        </div>
        <p className="text-xs text-[var(--portal-muted)]">
          {readOnly
            ? `${paths.length} submitted ${paths.length === 1 ? "photo" : "photos"}`
            : `${remainingSlots} of ${MAX_PROPERTY_IMAGES} photo slots remaining`}
        </p>
      </div>

      <p className="mt-2 text-sm leading-6 text-[var(--portal-muted)]">
        {readOnly
          ? "These submitted photos remain private and are visible only to you and authorized agency personnel."
          : "New photos stay out of the public listing until De Crown Agency approves this submission. JPEG, PNG or WebP; up to 4 MB each."}
      </p>

      {paths.map((path) => (
        <input key={path} type="hidden" name="photoPaths" value={path} />
      ))}
      {!readOnly ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || remainingSlots === 0}
          onChange={(event) => {
            const count = event.currentTarget.files?.length ?? 0;
            setSelectedCount(count);
            if (uploadOnSelect && count) void uploadPhotos();
          }}
          aria-label="Choose property photos"
          className="min-w-0 max-w-full flex-[1_1_16rem] rounded-lg border border-[var(--control-border)] bg-white px-3 py-2 text-sm text-[var(--portal-ink)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--portal-paper)] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[var(--portal-navy)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)] disabled:opacity-50"
        />
        {(!uploadOnSelect || busy || error) ? <button
          type="button"
          onClick={() => void uploadPhotos()}
          disabled={busy || remainingSlots === 0}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Saving photos…" : "Upload selected photos"}
        </button> : null}
        {selectedCount > 0 && !busy ? (
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-[var(--portal-navy)] underline underline-offset-4" onClick={() => {
            if (inputRef.current) inputRef.current.value = "";
            setSelectedCount(0);
            setError("");
          }}>Clear selection</button>
        ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" aria-live="polite" className="mt-3 text-sm text-[var(--portal-muted)]">
          {message}
        </p>
      ) : null}

      {paths.length > 0 ? (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {paths.map((path, index) => (
            <li
              key={path}
              className="overflow-hidden rounded-xl border border-[var(--portal-line)] bg-white"
            >
              <div className="relative aspect-[4/3]">
                <Image
                  src={`/api/provider/property-detail-photos?${new URLSearchParams({
                    propertyId,
                    submissionId,
                    path,
                  }).toString()}`}
                  alt={`Property photo ${index + 1} awaiting agency review`}
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 20vw, (min-width: 640px) 30vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2 px-3 py-1">
                <span className="text-xs font-medium text-[var(--portal-muted)]">
                  {readOnly ? "Submitted photo" : "Awaiting review"}
                </span>
                {!readOnly ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void removePhoto(path)}
                    className="inline-flex min-h-11 items-center text-xs font-semibold text-red-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50"
                  >
                    Remove
                    <span className="sr-only"> photo {index + 1}</span>
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-[var(--portal-line)] bg-white px-4 py-5 text-center text-sm text-[var(--portal-muted)]">
          No additional photos in this submission yet.
        </p>
      )}
    </section>
  );
}
