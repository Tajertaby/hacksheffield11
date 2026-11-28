// Every id in the app is a UUID, a slug ("demo-hash-maps", "hash-maps-3f2a1c") or "local-<uuid>".
export const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export const isValidId = (v: unknown): v is string => typeof v === "string" && ID_PATTERN.test(v);

export const invalidIds = (body: Record<string, unknown>, keys: readonly string[]) =>
  keys.filter((k) => !isValidId(body[k]));
