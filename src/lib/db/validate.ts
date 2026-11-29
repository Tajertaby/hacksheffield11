// Validates ids that arrive from the browser before they reach a query.

// Every id in the app is a UUID, a slug ("demo-hash-maps", "hash-maps-3f2a1c") or "local-<uuid>".
export const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/** True for ids made of safe characters and a sensible length. */
export const isValidId = (v: unknown): v is string => typeof v === "string" && ID_PATTERN.test(v);

/** Which of several ids are invalid, for one error message that names them. */
export const invalidIds = (body: Record<string, unknown>, keys: readonly string[]) =>
  keys.filter((k) => !isValidId(body[k]));
