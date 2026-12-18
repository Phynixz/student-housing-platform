export function generateRoomNumbers(prefixValue: string, first: string, last: string, existing: string[] = []) {
  const prefix = prefixValue.trim();
  if (prefix.length > 70 || !/^\d{1,6}$/.test(first) || !/^\d{1,6}$/.test(last)) {
    return { codes: [], error: "Enter a prefix and valid first and last room numbers." };
  }
  const start = Number(first);
  const end = Number(last);
  if (start < 1 || end < start || end - start + 1 + existing.length > 500) {
    return { codes: [], error: "Choose an increasing range with no more than 500 rooms in total." };
  }
  const codes = Array.from({ length: end - start + 1 }, (_, index) => prefix + String(start + index).padStart(first.length, "0"));
  const seen = new Set(existing.map((code) => code.trim().toLowerCase()).filter(Boolean));
  if (codes.some((code) => seen.has(code.toLowerCase()))) return { codes: [], error: "Some room names are already in the list." };
  return { codes, error: null };
}
