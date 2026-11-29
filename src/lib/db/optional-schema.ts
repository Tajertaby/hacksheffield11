// Lets a route keep working while the database is mid-upgrade and a new table doesn't exist yet.

// Keep established teaching and report routes available during a rolling schema upgrade.
export function whileMigrating<T>(fallback: T) {
  return (error: unknown): T => {
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") return fallback;
    throw error;
  };
}
