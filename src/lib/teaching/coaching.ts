// Coaching on top of the normal turn: pausing for a TA when the grader is unsure or the student is
// stuck, analogy hints in the student's own interests, and the occasional edge-case question for a
// confident student.

import type { UserProfile, TurnRequest, Concept, TurnGrade } from "@/shared/contract";
import { accountPool } from "@/lib/auth/account";
import { storageExample } from "@/shared/analogy";
import { loadProfile } from "./profile";
const scenes: Record<string, string> = {
  football: "a coach organising a football team",
  music: "a band rehearsing a song",
  gaming: "a player planning a move",
  cooking: "a cook organising a kitchen",
  art: "an artist arranging a palette",
  science: "a scientist planning a test",
};
/**
 * A hint built from the student's interest and style. It gives a picture to reason with, never the
 * fact itself.
 */
export function analogy(interest: string, style: UserProfile["style"], concept: string) {
  const scene = scenes[interest] ?? scenes.science;
  const example = storageExample(interest, concept);
  if (example)
    return (
      example +
      " " +
      (style === "step-by-step"
        ? "What would you try first?"
        : style === "examples"
          ? "How would your example work here?"
          : "What would you do?")
    );
  if (style === "examples") return `Imagine ${scene}. What example from that world could help me picture ${concept}?`;
  if (style === "step-by-step")
    return `Picture ${scene}. What would happen first, and how could that help me understand ${concept}?`;
  return `How would you explain ${concept} to ${scene}?`;
}
// A Beta(a,b) sample is the a-th order statistic of a+b-1 independent uniform draws for integer parameters.
function beta(wins: number, losses: number) {
  const samples = Array.from({ length: 1 + wins + losses }, () => Math.random()).sort((a, b) => a - b);
  return samples[wins];
}
/**
 * Thompson sampling over the student's interests: tries each, then favours the ones whose hints
 * actually raised their score.
 */
export function pickHintArm(profile: UserProfile, stats: { arm: string; wins: number; losses: number }[]) {
  let best = -1,
    chosen = profile.interests[0];
  for (const interest of profile.interests) {
    const arm = interest + ":" + profile.style;
    const row = stats.find((r) => r.arm === arm);
    const sample = beta(row?.wins ?? 0, row?.losses ?? 0);
    if (sample > best) {
      best = sample;
      chosen = interest;
    }
  }
  return chosen + ":" + profile.style;
}
/** Marks a hint as helpful if the next score rose by at least 0.2, which is the bandit's reward. */
export async function recordHintOutcome(req: TurnRequest, score: number) {
  await accountPool().query(
    "UPDATE hint_trials SET reward=($3::float-baseline>=0.2) WHERE session_id=$1 AND concept_id=$2 AND reward IS NULL",
    [req.sessionId, req.conceptId, score],
  );
}
/** Why a turn should go to a teaching assistant, or null if it shouldn't. */
export function reviewReason(text: string, confidence: number | null, scores: number[]) {
  if (/\b(flag (this|that)|wrong fact|incorrect lecture fact)\b/i.test(text)) return "flagged fact";
  if (/\b(dispute|disagree with (my|the) (score|grade)|grade is wrong)\b/i.test(text)) return "grade dispute";
  if (confidence !== null && confidence < 0.5) return "low confidence";
  if (
    scores.length >= 3 &&
    scores.at(-1)! < 0.75 &&
    scores.at(-1)! <= scores.at(-3)! &&
    scores.at(-2)! <= scores.at(-3)!
  )
    return "three turns without progress";
  return null;
}
/**
 * Adjusts a turn's move: pause for a TA, deliver their guidance, give a hint, or ask an edge case.
 * Null means keep the normal move.
 */
export async function coach(
  req: TurnRequest,
  concept: Concept,
  grade: TurnGrade,
  confidence: number | null,
  previous: number[],
  baseMove: string,
) {
  const db = accountPool(),
    args = [req.sessionId, concept.id];
  const reason = reviewReason(req.studentText, confidence, [...previous, grade.score]);
  if (reason)
    await db.query(
      "INSERT INTO teaching_reviews(id,session_id,concept_id,reason) VALUES($1,$2,$3,$4) ON CONFLICT(session_id,concept_id) DO NOTHING",
      [crypto.randomUUID(), ...args, reason],
    );
  const review = (
    await db.query("SELECT id,resolved_at FROM teaching_reviews WHERE session_id=$1 AND concept_id=$2", args)
  ).rows[0];
  if (review && !review.resolved_at)
    return {
      move: "paused_for_ta" as const,
      reply: "I’ve asked a teaching assistant to review this idea. Check back here for their guidance.",
      reviewId: review.id as string,
    };
  if (review) {
    const resolved = await db.query(
      "UPDATE teaching_reviews SET delivered=true WHERE id=$1 AND delivered=false RETURNING guidance,score",
      [review.id],
    );
    if (resolved.rowCount)
      return {
        move: "naive_question" as const,
        reply: String(resolved.rows[0].guidance),
        reviewedScore: Number(resolved.rows[0].score),
      };
  }

  await recordHintOutcome(req, grade.score);
  const profile = await loadProfile(req.userId);
  if (baseMove === "understood" && grade.score === 1 && !previous.length)
    return {
      move: "edge_case" as const,
      reply: `What would be a tricky exception to your explanation of ${concept.name}?`,
    };
  if (!profile) return null;
  if (
    /do not know|don't know|don’t know|not sure|no idea|i.m stuck/i.test(req.studentText) ||
    grade.caughtMistake === false ||
    (previous.length > 0 && previous.at(-1) === grade.score && grade.score < 0.75)
  ) {
    const stats = (
      await db.query(
        "SELECT arm, count(*) FILTER(WHERE reward)::int AS wins,count(*) FILTER(WHERE NOT reward)::int AS losses FROM hint_trials JOIN sessions USING(session_id) WHERE user_id=$1 GROUP BY arm",
        [req.userId],
      )
    ).rows;
    const arm = pickHintArm(
      profile,
      stats.map((r) => ({ arm: r.arm, wins: r.wins, losses: r.losses })),
    );
    const inserted = await db.query(
      "INSERT INTO hint_trials(session_id,concept_id,arm,baseline) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      [...args, arm, grade.score],
    );
    if (inserted.rowCount && baseMove === "planted_mistake")
      return {
        move: "planted_mistake" as const,
        reply:
          storageExample(arm.split(":")[0], concept.name) ?? `Imagine ${scenes[arm.split(":")[0]] ?? scenes.science}.`,
      };
    if (inserted.rowCount)
      return { move: "analogy_hint" as const, reply: analogy(arm.split(":")[0], profile.style, concept.name) };
  }
  return null;
}
