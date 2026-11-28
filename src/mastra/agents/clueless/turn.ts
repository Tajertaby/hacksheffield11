import { leaksMissingFact } from "@/guardrails/teaching";
// Latency: ONE structured LLM call returns the grade plus a reply for every move the decide
// step could pick this turn; TS then picks the move and its reply. The output is kept compact
// (statuses by index, only the replies that can be used), and a slow call is hedged with a
// second identical one, since the free tier sometimes stalls for 5-90s.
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
import { prescreenTurn, refusalResponse } from "@/guardrails/screen";
import { cluelessAgent } from "./agent";
import { SAFETY_SETTINGS } from "./safety";
import { hedged } from "./hedge";

const LLM_TIMEOUT_MS = 4000;
/** Start a second identical LLM call if the first hasn't answered by then (usual answer: ~1-1.5s). */
const LLM_HEDGE_MS = Number(process.env.LLM_HEDGE_MS) || 1500;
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

const statusEnum = z.enum(["covered", "missing", "wrong"]);

/** Compact output: statuses by index (not echoed facts), only replies this turn can use. */
function replySchema(moves: Set<TurnMove>, factCount: number, pending: boolean) {
  const r: Record<string, z.ZodString> = {};
  if (moves.has("naive_question")) r.naiveQuestion = z.string();
  if (moves.has("planted_mistake")) r.plantedMistake = z.string();
  if (moves.has("understood")) r.understood = z.string();
  if (moves.has("session_complete")) r.complete = z.string();
  const base = {
    statuses: z.array(statusEnum).describe(`exactly ${factCount} items: one per key fact, in order`),
    replies: z.object(r),
  };
  return pending ? z.object({ ...base, caughtMistake: z.boolean() }) : z.object(base);
}
type LlmOut = { statuses: z.infer<typeof statusEnum>[]; caughtMistake?: boolean; replies: Record<string, string> };

export async function runTurn(rawReq: TurnRequest, db: Db): Promise<TurnResponse> {
  if (!rawReq.studentText?.trim()) throw new TurnError("studentText is required", 400);
  const pack = await db.getStudyPack(rawReq.lectureId);
  if (!pack) throw new TurnError(`Unknown lecture ${rawReq.lectureId}`, 404);
  const idx = pack.concepts.findIndex((c) => c.id === rawReq.conceptId);
  if (idx < 0) throw new TurnError(`Unknown concept ${rawReq.conceptId}`, 400);
  const concept = pack.concepts[idx];
  const next = pack.concepts[idx + 1] ?? null;

  const { req, refused } = prescreenTurn(rawReq, pack, concept);
  if (!req.studentText) throw new TurnError("studentText is required", 400);
  if (refused) {
    console.warn(`[screen] turn input refused: ${refused}`); // reason only: never log what they said
    return refusalResponse(refused, concept, req);
  }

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
  let llmInfo = "heuristic fallback";

  try {
    if (!hasGeminiKey()) throw new Error("no GEMINI_API_KEY");
    if (Date.now() < llmDownUntil) throw new Error("LLM cooling down after a quota/rate-limit error");
    const prompt = [
      `LECTURE: ${pack.title}`,
      `CURRENT TOPIC: ${concept.name}`,
      `KEY FACTS (return one status per fact, in this order):`,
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

    const schema = replySchema(possible, concept.keyFacts.length, Boolean(req.pendingMistake));
    const llmStarted = Date.now();
    const {
      value: out,
      attempts,
      winner,
    } = await hedged(
      async (signal) => {
        const res = await cluelessAgent.generate(prompt, {
          structuredOutput: { schema },
          modelSettings: { temperature: 0.4 },
          // If Gemini blocks a turn, there's no structured output and we fall back to a template reply.
          providerOptions: { google: { ...fastGoogleOptions.google, safetySettings: SAFETY_SETTINGS } },
          abortSignal: signal,
        });
        const o = res.object as LlmOut | undefined;
        if (!o?.statuses) throw new Error("LLM returned no structured output (bad JSON or aborted)");
        return o;
      },
      { hedgeAfterMs: LLM_HEDGE_MS, timeoutMs: LLM_TIMEOUT_MS },
    );
    llmInfo = `llm ${Date.now() - llmStarted}ms${attempts > 1 ? `, hedged (attempt ${winner} won)` : ""}`;
    const factStatuses = concept.keyFacts.map((fact, i) => ({ fact, status: out.statuses[i] ?? "missing" }));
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
    llmInfo = "heuristic fallback";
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

  let reply = clampReply(llmReply?.trim() || fallbackReply[move]);
  if (leaksMissingFact(reply, grade)) {
    reply = clampReply(fallbackReply[move]);
    if (llmReply && move === "naive_question") {
      try {
        const replacement = await cluelessAgent.generate(
          `Ask one short follow-up about the student's own words without supplying any facts. Student said: ${JSON.stringify(req.studentText)}`,
          {
            structuredOutput: { schema: z.object({ question: z.string() }) },
            providerOptions: { google: { ...fastGoogleOptions.google, safetySettings: SAFETY_SETTINGS } },
            abortSignal: AbortSignal.timeout(2000),
          },
        );
        const question = clampReply(replacement.object?.question ?? "");
        if (question.endsWith("?") && !leaksMissingFact(question, grade)) reply = question;
      } catch {
        /* use the lecture's fallback question */
      }
    }
    if (leaksMissingFact(reply, grade)) reply = "Can you explain that part in your own words?";
  }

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

  console.log(`[turn] ${move} (${llmInfo})`);
  return {
    reply,
    move,
    conceptId: concept.id,
    nextConceptId: move === "understood" && next ? next.id : null,
    plantedMistake,
    grade,
  };
}
