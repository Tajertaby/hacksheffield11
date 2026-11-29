// A learner's profile as their friends see it: points, streak, friend count, interests and what
// they've been practising. Only accepted friends (and the learner) can read it. Names, emails and
// phone numbers are never included.

import { accountPool } from "@/lib/auth/account";
import { streakFrom } from "@/lib/streak";
import { masteryStatus, type MasteryStatus } from "@/shared/contract";

/** One idea from the lecture they're on, with how well they've explained it so far. */
export interface PreviewConcept {
  name: string;
  /** "untouched" until they've explained it once. */
  status: MasteryStatus | "untouched";
}

/** A lecture they've practised. */
export interface RecentLecture {
  lectureId: string;
  title: string;
  sessions: number;
  lastPractised: string;
}

/** What GET /api/friends/[username] returns. */
export interface FriendProfile {
  username: string;
  self: boolean;
  memberSince: string;
  friends: number;
  points: number;
  streak: number;
  interests: string[];
  /** The lecture they practised most recently, with its ideas. */
  practising: (RecentLecture & { concepts: PreviewConcept[] }) | null;
  /** Up to five lectures, newest first (includes the one above). */
  recent: RecentLecture[];
}

/** Lectures to list on a profile. */
const RECENT_LIMIT = 5;

/** Pairs each concept of a pack with the learner's best score on it, in lecture order. */
export function previewConcepts(concepts: { id: string; name: string }[], best: Map<string, number>): PreviewConcept[] {
  return concepts.map((c) => {
    const score = best.get(c.id);
    return { name: c.name, status: score === undefined ? "untouched" : masteryStatus(score) };
  });
}

/** The profile, "missing" if no one has that username, or "private" if you aren't friends. */
export async function friendProfile(
  viewerId: string,
  username: string,
): Promise<FriendProfile | "missing" | "private"> {
  const db = accountPool();
  const target = await db.query<{ id: string; username: string; created_at: Date }>(
    "SELECT id,username,created_at FROM learner_accounts WHERE username=$1",
    [username],
  );
  const account = target.rows[0];
  if (!account) return "missing";
  const self = account.id === viewerId;
  if (!self) {
    const friends = await db.query(
      `SELECT 1 FROM learner_friendships WHERE accepted AND
       ((requester=$1 AND recipient=$2) OR (requester=$2 AND recipient=$1))`,
      [viewerId, account.id],
    );
    if (!friends.rowCount) return "private";
  }
  const id = account.id;
  const [friends, points, recent, days, prefs] = await Promise.all([
    db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM learner_friendships WHERE accepted AND (requester=$1 OR recipient=$1)",
      [id],
    ),
    // Same rule as the leaderboard: the best explanation of each concept, up to 100 points.
    db.query<{ n: number }>(
      `SELECT coalesce(sum(points),0)::int AS n FROM (
         SELECT round(max(e.score)::numeric*100) AS points FROM teach_events e
         JOIN sessions s ON s.session_id=e.session_id AND s.user_id=e.user_id AND s.lecture_id=e.lecture_id
         WHERE e.user_id=$1 AND e.event_type='explained' AND e.lecture_id <> 'demo-hash-maps'
         GROUP BY e.lecture_id,e.concept_id) b`,
      [id],
    ),
    db.query<{ lecture_id: string; title: string; sessions: number; last: Date }>(
      `SELECT s.lecture_id,p.title,count(*)::int AS sessions,max(s.created_at) AS last
       FROM sessions s JOIN study_packs p ON p.lecture_id=s.lecture_id
       WHERE s.user_id=$1 GROUP BY s.lecture_id,p.title ORDER BY last DESC LIMIT $2`,
      [id, RECENT_LIMIT],
    ),
    db.query<{ d: string }>(
      `SELECT DISTINCT to_char(time AT TIME ZONE 'UTC','YYYY-MM-DD') AS d FROM teach_events
       WHERE user_id=$1 AND event_type='explained' AND time > now() - interval '400 days'`,
      [id],
    ),
    db.query<{ interests: unknown }>(
      "SELECT profile->'interests' AS interests FROM learner_preferences WHERE account_id=$1",
      [id],
    ),
  ]);
  const lectures: RecentLecture[] = recent.rows.map((r) => ({
    lectureId: r.lecture_id,
    title: r.title,
    sessions: r.sessions,
    lastPractised: r.last.toISOString(),
  }));
  let practising: FriendProfile["practising"] = null;
  if (lectures[0]) {
    const [pack, best] = await Promise.all([
      db.query<{ concepts: { id: string; name: string }[] }>(
        "SELECT pack->'concepts' AS concepts FROM study_packs WHERE lecture_id=$1",
        [lectures[0].lectureId],
      ),
      db.query<{ concept_id: string; best: number }>(
        `SELECT concept_id,max(score) AS best FROM teach_events
         WHERE user_id=$1 AND lecture_id=$2 AND event_type='explained' GROUP BY concept_id`,
        [id, lectures[0].lectureId],
      ),
    ]);
    const scores = new Map(best.rows.map((r) => [r.concept_id, Number(r.best)]));
    practising = { ...lectures[0], concepts: previewConcepts(pack.rows[0]?.concepts ?? [], scores) };
  }
  const interests = prefs.rows[0]?.interests;
  return {
    username: account.username,
    self,
    memberSince: account.created_at.toISOString(),
    friends: friends.rows[0]?.n ?? 0,
    points: points.rows[0]?.n ?? 0,
    streak: streakFrom(days.rows.map((r) => r.d)).streak,
    interests: Array.isArray(interests) ? interests.filter((i): i is string => typeof i === "string") : [],
    practising,
    recent: lectures,
  };
}
