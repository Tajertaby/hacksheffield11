// Points earned each day by the signed-in learner and their friends, for the Leaderboards chart.
// Same rules as the leaderboard: points are a learner's best score on each idea × 100, so a day's
// points are how much those bests went up that day. Each person's days add up to their total.
import { accountFor, accountPool } from "@/lib/auth/account";
import { apiError } from "@/shared/api-error";

const DAYS = 14;

/** The last 14 days (UTC), oldest first, as YYYY-MM-DD. */
function lastDays(now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: DAYS }, (_, i) =>
    new Date(today - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Daily points for you and your accepted friends over the last two weeks. */
export async function GET(req: Request) {
  try {
    const me = await accountFor(req);
    if (!me) return apiError("Sign in to see your friends.", 401);
    const result = await accountPool().query<{ username: string; self: boolean; day: string | null; points: number }>(
      `WITH members AS (
         SELECT $1::text AS id UNION
         SELECT CASE WHEN requester=$1 THEN recipient ELSE requester END FROM learner_friendships
           WHERE accepted AND (requester=$1 OR recipient=$1)
       ), daily AS (
         SELECT e.user_id, e.lecture_id, e.concept_id, date_trunc('day', e.time) AS day, max(e.score) AS best
         FROM members m JOIN teach_events e ON e.user_id=m.id
         JOIN sessions s ON s.session_id=e.session_id AND s.user_id=m.id AND s.lecture_id=e.lecture_id
         WHERE e.event_type='explained' AND e.lecture_id <> 'demo-hash-maps'
         GROUP BY 1, 2, 3, 4
       ), running AS (
         SELECT user_id, lecture_id, concept_id, day,
                round(max(best) OVER (PARTITION BY user_id, lecture_id, concept_id ORDER BY day)::numeric * 100) AS best_so_far
         FROM daily
       ), gains AS (
         SELECT user_id, day,
                best_so_far - coalesce(lag(best_so_far) OVER (PARTITION BY user_id, lecture_id, concept_id ORDER BY day), 0) AS gain
         FROM running
       )
       SELECT a.username, a.id=$1 AS self, to_char(g.day, 'YYYY-MM-DD') AS day, coalesce(sum(g.gain), 0)::int AS points
       FROM members m JOIN learner_accounts a ON a.id=m.id
       LEFT JOIN gains g ON g.user_id=m.id AND g.day >= date_trunc('day', now()) - make_interval(days => $2)
       GROUP BY a.username, a.id, g.day`,
      [me.id, DAYS - 1],
    );
    const days = lastDays();
    const people = new Map<string, { username: string; self: boolean; points: number[] }>();
    for (const row of result.rows) {
      const person = people.get(row.username) ?? { username: row.username, self: row.self, points: days.map(() => 0) };
      const i = row.day ? days.indexOf(row.day) : -1;
      if (i >= 0) person.points[i] += row.points;
      people.set(row.username, person);
    }
    // You first, then friends by points earned this fortnight.
    const sum = (p: { points: number[] }) => p.points.reduce((a, b) => a + b, 0);
    const list = [...people.values()].sort((a, b) => Number(b.self) - Number(a.self) || sum(b) - sum(a));
    return Response.json({ days, people: list }, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return apiError("Daily points are temporarily unavailable.", 503);
  }
}
