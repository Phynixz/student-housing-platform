import sharp from "sharp";
import { maxFileBytes, passportError } from "@/lib/application-image";

export async function validateEvidence(file: File, passport: boolean) {
  if (!file.size || file.size > maxFileBytes) throw new Error("Invalid size");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!passport && bytes.subarray(0, 5).toString() === "%PDF-") return { file, mime: "application/pdf" };
  const image = sharp(bytes, { limitInputPixels: 4096 * 4096, failOn: "warning" });
  const info = await image.metadata();
  if (!["jpeg", "png", "webp"].includes(info.format) || (info.pages ?? 1) > 1)
    throw new Error("Invalid format");
  const { width, height } = info.autoOrient;
  if (passport && passportError(width, height)) throw new Error("Invalid aspect");
  // Decode fully, apply rotation and strip metadata before private storage.
  const result = await image
    .rotate()
    .resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer();
  if (result.length > maxFileBytes) throw new Error("Encoded file too large");
  return {
    file: new File([new Uint8Array(result)], "evidence.webp", { type: "image/webp" }),
    mime: "image/webp",
  };
}
