/** Private friend requests and progression scores for the signed-in learner. */
import { accountFor, accountPool } from "@/lib/auth/account";
import { apiError } from "@/shared/api-error";

const reply = (data: unknown) => Response.json(data, { headers: { "cache-control": "private, no-store" } });

/** Rank the viewer and accepted friends using each concept's best stored explanation. */
export async function GET(req: Request) {
  try {
    const me = await accountFor(req);
    if (!me) return apiError("Sign in to see your friends.", 401);
    const db = accountPool();
    const [scores, requests] = await Promise.all([
      db.query(
        `WITH members AS (
        SELECT $1::text AS id UNION
        SELECT CASE WHEN requester=$1 THEN recipient ELSE requester END FROM learner_friendships
          WHERE accepted AND (requester=$1 OR recipient=$1)
      ), best AS (
        SELECT e.user_id,e.lecture_id,e.concept_id,round(max(e.score)::numeric*100) AS points
        FROM members m JOIN teach_events e ON e.user_id=m.id
        JOIN sessions s ON s.session_id=e.session_id AND s.user_id=m.id AND s.lecture_id=e.lecture_id
        WHERE e.event_type='explained' AND e.lecture_id <> 'demo-hash-maps'
        GROUP BY e.user_id,e.lecture_id,e.concept_id
      ), totals AS (
        SELECT a.username,a.id=$1 AS self,coalesce(sum(b.points),0)::int AS points
        FROM members m JOIN learner_accounts a ON a.id=m.id LEFT JOIN best b ON b.user_id=m.id
        GROUP BY a.id,a.username
      ) SELECT *,rank() OVER (ORDER BY points DESC)::int AS rank FROM totals ORDER BY points DESC,username`,
        [me.id],
      ),
      db.query(
        `SELECT a.username,f.recipient=$1 AS incoming FROM learner_friendships f
        JOIN learner_accounts a ON a.id=CASE WHEN f.requester=$1 THEN f.recipient ELSE f.requester END
        WHERE NOT f.accepted AND (f.requester=$1 OR f.recipient=$1) ORDER BY a.username`,
        [me.id],
      ),
    ]);
    return reply({ leaderboard: scores.rows, requests: requests.rows });
  } catch {
    return apiError("Friends are temporarily unavailable.", 503);
  }
}

/** Send an invitation, respond to one, or end a connection belonging to this account. */
export async function POST(req: Request) {
  if (req.headers.get("x-clueless-account") !== "1" || !req.headers.get("content-type")?.startsWith("application/json"))
    return apiError("Invalid friend request.", 400);
  const body = await req.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!/^[a-z0-9_-]{3,32}$/.test(username) || !["invite", "accept", "remove"].includes(body?.action))
    return apiError("Enter a valid username.", 400);
  try {
    const me = await accountFor(req);
    if (!me) return apiError("Sign in to manage friends.", 401);
    if (username === me.username) return apiError("Enter another learner’s username.", 400);
    const db = accountPool();
    const target = await db.query("SELECT id FROM learner_accounts WHERE username=$1", [username]);
    if (!target.rowCount) return apiError("No learner has that username.", 404);
    const ids = [me.id, target.rows[0].id];
    if (body.action === "invite") {
      const result = await db.query(
        "INSERT INTO learner_friendships(requester,recipient) VALUES($1,$2) ON CONFLICT DO NOTHING",
        ids,
      );
      if (!result.rowCount) return apiError("You already have a connection or pending request with this learner.", 409);
    } else if (body.action === "accept") {
      const result = await db.query(
        "UPDATE learner_friendships SET accepted=true WHERE recipient=$1 AND requester=$2 AND NOT accepted",
        ids,
      );
      if (!result.rowCount) return apiError("No incoming request from this learner.", 404);
    } else {
      await db.query(
        "DELETE FROM learner_friendships WHERE (requester=$1 AND recipient=$2) OR (requester=$2 AND recipient=$1)",
        ids,
      );
    }
    return reply({ ok: true });
  } catch {
    return apiError("Couldn’t update this friendship. Try again.", 503);
  }
}
