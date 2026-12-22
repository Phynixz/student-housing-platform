import { parsePhoneNumberFromString } from "libphonenumber-js/max";

export const contactMessage =
  "Enter a valid Nigerian phone number or include the international country code, such as +44.";
export const submissionContactMessage =
  "Save a valid contact phone number in Account settings before submitting your property.";

export function landlordPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const input = value.trim();
  if (!/^\+?[0-9() .-]{7,40}$/.test(input)) return null;
  const digits = input.replace(/[() .-]/g, "");
  const number = parsePhoneNumberFromString(
    digits.replace(/^00/, "+").replace(/^234(?=\d{10}$)/, "+234"),
    { defaultCountry: "NG", extract: false },
  );
  return number?.isValid() && /^\+[1-9]\d{6,14}$/.test(number.number) ? number.number : null;
}
