// Daily practice streaks: how many days in a row someone has taught Clueless. Days are UTC dates,
// matching the daily_mastery buckets they're read from (fine for UK users; elsewhere a late-night
// session can land on the next day).

/** A UTC date as YYYY-MM-DD. */
export const dayOf = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The current streak, counting back from today. If they haven't practised yet today the streak is
 * still alive from yesterday, so it isn't shown as broken until a whole day is missed.
 */
export function streakFrom(days: Iterable<string>, now = new Date()): { streak: number; today: boolean } {
  const set = new Set(days);
  const today = set.has(dayOf(now));
  const cursor = new Date(now);
  if (!today) cursor.setUTCDate(cursor.getUTCDate() - 1);
  let streak = 0;
  while (set.has(dayOf(cursor))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { streak, today };
}
