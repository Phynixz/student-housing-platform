"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { imageTypes, maxFileBytes, passportError } from "@/lib/application-image";

export default function PassportInput() {
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const selection = useRef(0);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function validate(input: HTMLInputElement) {
    const version = ++selection.current;
    const file = input.files?.[0];
    setPreview("");
    setError("");
    input.setCustomValidity("");
    if (!file) return;
    input.setCustomValidity("Please wait for the photograph preview.");
    let message = "";
    if (!imageTypes.includes(file.type) || file.size > maxFileBytes)
      message = "Choose a JPEG, PNG or WebP file up to 900 KB.";
    else {
      try {
        const bitmap = await createImageBitmap(file);
        message = passportError(bitmap.width, bitmap.height);
        bitmap.close();
      } catch {
        message = "This image could not be opened.";
      }
    }
    if (version !== selection.current) return;
    input.setCustomValidity(message);
    setError(message);
    if (!message) setPreview(URL.createObjectURL(file));
  }

  return (
    <div className="grid gap-2">
      <label className="font-semibold">
        Passport photograph (required)
        <input
          className="mt-2 block max-w-full font-normal"
          name="file"
          type="file"
          required
          accept={imageTypes.join(",")}
          onChange={(e) => void validate(e.currentTarget)}
        />
      </label>
      <p className="text-xs text-[var(--muted)]">
        JPEG, PNG or WebP up to 900 KB. Use a square or portrait image with 300–4096 pixels per side.
      </p>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {preview && (
        <Image
          unoptimized
          src={preview}
          alt="Selected passport photograph"
          width={128}
          height={160}
          className="h-40 w-32 rounded border object-contain"
        />
      )}
    </div>
  );
}
