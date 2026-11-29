// localStorage that never throws: private browsing or blocked storage just means settings and best
// scores last for this visit only. Used by the games.

/** The stored value, or null when missing or storage is blocked. */
export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves a value, silently doing nothing when storage is blocked. */
export function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* only for this visit */
  }
}
