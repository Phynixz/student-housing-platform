export function holdRequestStorageKey(roomId: string, sessionId: string) {
  return `room-hold:${sessionId}:${roomId}`;
}
