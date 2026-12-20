export const imageTypes = ["image/jpeg", "image/png", "image/webp"];
export const maxFileBytes = 900000;

export function passportError(width: number, height: number) {
  return width < 300 ||
    height < 300 ||
    width > 4096 ||
    height > 4096 ||
    width > height ||
    width / height < 0.65
    ? "Use a square or portrait photograph, 300 to 4096 pixels per side. Width must be at least 65% of height."
    : "";
}
