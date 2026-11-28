// One Clueless turn: grade (LLM) → decide (plain TS) → speak (LLM-written reply).
// Latency: ONE structured LLM call returns the grade plus a reply for every move the decide
// step could pick this turn; TS then picks the move and its reply.
import { z } from "zod";
import type { Db, TurnMove, TurnRequest, TurnResponse } from "@/shared/contract";
import {
  conceptProgress,
  decide,
  eventsForTurn,
  heuristicGrade,
  plantLine,
  scoreOf,
  type DecideInput,
} from "@/shared/engine";
import { fastGoogleOptions, hasGeminiKey } from "@/shared/gemini";
import { cluelessAgent } from "./agent";

const LLM_TIMEOUT_MS = 4000;
/** After a quota/rate-limit error, skip the LLM for a while so fallback turns stay instant. */
const LLM_COOLDOWN_MS = 60_000;
let llmDownUntil = 0;

export class TurnError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Keep spoken replies to Clueless's rule: at most 2 short sentences. */
export function clampReply(text: string): string {
  const clean = text
    .replace(/[*_#`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = clean.match(/[^.!?]+[.!?]+["')\]]?|[^.!?]+$/g) ?? [clean];
  return sentences
    .slice(0, 2)
    .map((s) => s.trim())
    .join(" ");
}

function replySchema(moves: Set<TurnMove>) {
  const r: Record<string, z.ZodString> = {};
  if (moves.has("naive_question")) r.naiveQuestion = z.string();
  if (moves.has("planted_mistake")) r.plantedMistake = z.string();
  if (moves.has("understood")) r.understood = z.string();
  if (moves.has("session_complete")) r.complete = z.string();
  return z.object({
    factStatuses: z.array(z.object({ fact: z.string(), status: z.enum(["covered", "missing", "wrong"]) })),
    caughtMistake: z.boolean().nullable(),
    replies: z.object(r),
  });
}

export async function runTurn(req: TurnRequest, db: Db): Promise<TurnResponse> {
  if (!req.studentText?.trim()) throw new TurnError("studentText is required", 400);
  const pack = await db.getStudyPack(req.lectureId);
  if (!pack) throw new TurnError(`Unknown lecture ${req.lectureId}`, 404);
  const idx = pack.concepts.findIndex((c) => c.id === req.conceptId);
  if (idx < 0) throw new TurnError(`Unknown concept ${req.conceptId}`, 400);
  const concept = pack.concepts[idx];
  const next = pack.concepts[idx + 1] ?? null;

  const events = await db.getSessionEvents(req.sessionId);
  const progress = conceptProgress(events, req.sessionId, concept.id);
  const turn = progress.turnsSoFar + 1;
  const decideBase: Omit<DecideInput, "score"> = {
    conceptIndex: idx,
    isLastConcept: !next,
    turnInConcept: turn,
    mistakesPlantedInConcept: progress.mistakesResolved + (req.pendingMistake ? 1 : 0),
    pendingMistake: req.pendingMistake,
    hasMisconceptions: concept.misconceptions.length > 0,
  };
  // Which moves are reachable for any score? Only ask the LLM for those replies.
  const possible = new Set([0, 0.5, 1].map((score) => decide({ ...decideBase, score })));
  const misconception = concept.misconceptions[0] ?? null;

  const studentTexts = [...req.history.filter((m) => m.role === "student").map((m) => m.text), req.studentText];
  let grade: TurnResponse["grade"];
  let replies: Partial<Record<"naiveQuestion" | "plantedMistake" | "understood" | "complete", string>> = {};

  try {
    if (!hasGeminiKey()) throw new Error("no GEMINI_API_KEY");
    if (Date.now() < llmDownUntil) throw new Error("LLM cooling down after a quota/rate-limit error");
    const prompt = [
      `LECTURE: ${pack.title}`,
      `CURRENT TOPIC: ${concept.name}`,
      `KEY FACTS (grade these, return them verbatim and in order):`,
      ...concept.keyFacts.map((f, i) => `${i + 1}. ${f}`),
      req.pendingMistake
        ? `PENDING PLANTED MISTAKE (you said this last turn): "${req.pendingMistake}"`
        : `PENDING PLANTED MISTAKE: none`,
      possible.has("planted_mistake") && misconception ? `MISCONCEPTION TO PLANT if asked: "${misconception}"` : "",
      next ? `NEXT TOPIC: ${next.name}` : "",
      ``,
      `CONVERSATION SO FAR ON THIS TOPIC (only Classmate lines count for grading):`,
      ...req.history.slice(-8).map((m) => `${m.role === "student" ? "Classmate" : "You"}: ${m.text}`),
      `Classmate (just now): ${req.studentText}`,
      ``,
      `Write replies for: ${[...possible].join(", ")}.`,
    ]
      .filter(Boolean)
      .join("\n");

    const res = await cluelessAgent.generate(prompt, {
      structuredOutput: { schema: replySchema(possible) },
      modelSettings: { temperature: 0.4 },
      providerOptions: fastGoogleOptions,
      abortSignal: AbortSignal.timeout(LLM_TIMEOUT_MS),
    });
    const out = res.object as z.infer<ReturnType<typeof replySchema>> | undefined;
    if (!out?.factStatuses) throw new Error("LLM returned no structured output (timeout or bad JSON)");
    // Trust our fact list, not the model's copy of it.
    const factStatuses = concept.keyFacts.map((fact, i) => ({
      fact,
      status: out.factStatuses[i]?.status ?? "missing",
    }));
    grade = {
      factStatuses,
      score: scoreOf(factStatuses),
      caughtMistake: req.pendingMistake ? out.caughtMistake === true : null,
    };
    replies = out.replies;
  } catch (err) {
    const msg = (err as Error).message ?? String(err);
    if (/quota|rate.?limit|429|RESOURCE_EXHAUSTED/i.test(msg)) llmDownUntil = Date.now() + LLM_COOLDOWN_MS;
    console.warn("[turn] LLM unavailable, using heuristic grading:", msg.split("\n")[0].slice(0, 160));
    grade = heuristicGrade(concept, studentTexts, req.pendingMistake, req.studentText);
  }

  const move = decide({ ...decideBase, score: grade.score });
  const plantedMistake = move === "planted_mistake" ? misconception : null;

  const fallbackReply: Record<TurnMove, string> = {
    naive_question:
      concept.naiveQuestions[(turn - 1) % Math.max(1, concept.naiveQuestions.length)] ?? "Wait, how does that work?",
    planted_mistake: plantLine(misconception ?? ""),
    understood: `Ahh, that makes sense now. So what's the deal with ${next?.name.toLowerCase()}?`,
    session_complete: `Okay, I think I actually get ${pack.title.toLowerCase()} now. Thanks!`,
  };
  const llmReply = {
    naive_question: replies.naiveQuestion,
    planted_mistake: replies.plantedMistake,
    understood: replies.understood,
    session_complete: replies.complete,
  }[move];

  for (const e of eventsForTurn({
    sessionId: req.sessionId,
    userId: req.userId,
    lectureId: pack.lectureId,
    conceptId: concept.id,
    grade,
    move,
    pendingMistake: req.pendingMistake,
  })) {
    await db.logTeachEvent(e);
  }

  return {
    reply: clampReply(llmReply?.trim() ? llmReply : fallbackReply[move]),
    move,
    conceptId: concept.id,
    nextConceptId: move === "understood" && next ? next.id : null,
    plantedMistake,
    grade,
  };
}
