export interface ProposedRoomRange {
  prefix: string;
  start: number;
  end: number;
  width: number;
}

export function parseProposedRoomRanges(
  formData: FormData,
  reportedRoomCount: number,
): { ranges: ProposedRoomRange[]; error: string | null } {
  const prefixes = formData.getAll("roomRangePrefix");
  const starts = formData.getAll("roomRangeStart");
  const ends = formData.getAll("roomRangeEnd");
  const invalid = {
    ranges: [],
    error: "Check the room ranges. Use up to 20 non-overlapping ranges with no more than 500 rooms in total.",
  };
  if (prefixes.length !== starts.length || starts.length !== ends.length || starts.length > 20) return invalid;

  const ranges: ProposedRoomRange[] = [];
  const identifiers = new Set<string>();
  for (let index = 0; index < starts.length; index++) {
    const prefix = String(prefixes[index]).trim();
    const startText = String(starts[index]).trim();
    const endText = String(ends[index]).trim();
    if (!prefix && !startText && !endText) continue;
    if (prefix.length > 70 || !/^\d{1,6}$/.test(startText) || !/^\d{1,6}$/.test(endText)) return invalid;
    const start = Number(startText);
    const end = Number(endText);
    const width = startText.length;
    if (start < 1 || end < start || end - start >= 500) return invalid;
    for (let room = start; room <= end; room++) {
      const code = (prefix + String(room).padStart(width, "0")).toLowerCase();
      if (identifiers.has(code)) return invalid;
      identifiers.add(code);
    }
    if (identifiers.size > 500 || identifiers.size > reportedRoomCount) return invalid;
    ranges.push({ prefix, start, end, width });
  }
  return { ranges, error: null };
}
