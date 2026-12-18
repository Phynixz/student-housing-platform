import type { ProposedRoomRange } from "@/lib/provider/proposed-room-ranges";

export function roomProposalProgress(range: ProposedRoomRange, registered: ReadonlySet<string>) {
  const codes = Array.from({ length: range.end - range.start + 1 }, (_, offset) =>
    range.prefix + String(range.start + offset).padStart(range.width, "0"),
  );
  const registeredCount = codes.filter((code) => registered.has(code.toLowerCase())).length;
  return { first: codes[0], last: codes[codes.length - 1], total: codes.length, registeredCount };
}
