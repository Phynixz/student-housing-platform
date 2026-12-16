export function parseLandlordReportedPhysicalRoomCount(
  value: FormDataEntryValue | null,
): number | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!/^\d+(?:\.0+)?$/.test(text)) return null;

  const count = Number(text);
  return Number.isSafeInteger(count) && count > 0 && count <= 2_147_483_647
    ? count
    : null;
}
