// The TA review queue: turns Clueless paused because the grader was unsure, the student disputed a
// grade, flagged a fact, or made no progress for three turns. Also returns which ideas the most
// learners are stuck on.

import { apiError } from "@/shared/api-error";
import { accountPool } from "@/lib/auth/account";
import { isTeachingAssistant } from "@/lib/teaching/reviews";
/** Pending reviews with the turns that led to them, plus class-wide gaps. TA accounts only. */
export async function GET(req: Request) {
  try {
    if (!(await isTeachingAssistant(req)))
      return apiError("A teaching assistant account is required.", 403, "forbidden");
    const result = await accountPool().query(`SELECT r.id,r.concept_id AS concept,r.reason,p.title,
 (SELECT jsonb_agg(t.data ORDER BY t.created_at) FROM teaching_traces t WHERE t.session_id=r.session_id AND t.data->>'conceptId'=r.concept_id) AS turns
 FROM teaching_reviews r JOIN sessions s USING(session_id) JOIN study_packs p USING(lecture_id)
 WHERE r.resolved_at IS NULL ORDER BY r.created_at LIMIT 100`);
    const gaps = await accountPool().query(
      `SELECT p.title,e.concept_id AS concept,count(DISTINCT e.user_id)::int AS learners FROM teach_events e JOIN study_packs p USING(lecture_id) WHERE e.event_type='missed_fact' AND e.user_id LIKE 'acct-%' AND e.time>now()-interval '14 days' GROUP BY p.title,e.concept_id ORDER BY learners DESC LIMIT 10`,
    );
    return Response.json(
      { reviews: result.rows, gaps: gaps.rows },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch {
    return apiError("The review queue is unavailable.", 503, "unavailable");
  }
}
