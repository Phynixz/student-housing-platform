const roomCountColumn = ",reported_physical_room_count";

export async function fetchWithOptionalRoomCount<T>(
  fetchRows: (path: string) => Promise<T[]>,
  path: string,
): Promise<{ rows: T[]; roomCountAvailable: boolean }> {
  try {
    return { rows: await fetchRows(path), roomCountAvailable: true };
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/"code"\s*:\s*"42703"/.test(error.message) ||
      !/"message"\s*:\s*"column property_detail_submissions\.reported_physical_room_count does not exist"/.test(
        error.message,
      ) ||
      !path.includes(roomCountColumn)
    ) {
      throw error;
    }

    console.warn("The landlord-reported physical-room count column is unavailable.");
    return {
      rows: await fetchRows(path.replace(roomCountColumn, "")),
      roomCountAvailable: false,
    };
  }
}
