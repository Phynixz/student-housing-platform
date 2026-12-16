export async function isMissingStorageObject(response: Response) {
  if (response.status === 404) return true;
  if (response.status !== 400) return false;

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return false;
  }

  return (
    typeof body === "object" &&
    body !== null &&
    "statusCode" in body &&
    (body.statusCode === "404" || body.statusCode === 404) &&
    "error" in body &&
    body.error === "not_found" &&
    "message" in body &&
    body.message === "Object not found"
  );
}
