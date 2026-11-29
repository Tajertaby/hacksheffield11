// The turn as a Mastra workflow: screen, search the lecture, grade and write candidate replies in
// parallel, then respond. Each model call can fail on its own and fall back, so a slow model never
// stops the session.

import { whileMigrating } from "@/lib/db/optional-schema";
import { coach } from "@/lib/teaching/coaching";
import type { CoreTurnMove } from "@/shared/contract";
import { getGuestDb } from "@/lib/db";
// One teaching turn as a Mastra workflow:
//   screen → librarian → (grader ∥ persona) → respond
// The grader and the Clueless persona run in parallel, so the turn costs one LLM round trip of
// latency for two agents. Each is hedged (a second identical call if the first is slow, since
// the free tier sometimes stalls for 5-90s) and each fails independently: no grade → keyword
// grading, no replies → the lecture's template lines. The move itself is picked in plain TS.
import { createStep, createWorkflow } from "@mastra/core/workflows";
import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";
import { prescreenTurn, refusalResponse } from "@/guardrails/screen";
import { leaksMissingFact } from "@/guardrails/teaching";
import { cluelessAgent } from "@/mastra/agents/clueless/agent";
import { hedged } from "@/mastra/agents/clueless/hedge";
import { SAFETY_SETTINGS } from "@/mastra/agents/clueless/safety";
import { graderAgent } from "@/mastra/agents/grader/agent";
import { searchLecture, type LectureHit } from "@/mastra/tools/lecture-search";
import {
  formatTime,
  type Db,
  type StudyPack,
  type TurnMove,
  type TurnRequest,
  type TurnResponse,
} from "@/shared/contract";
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

const LLM_TIMEOUT_MS = 4000;
/** Start a second identical LLM call if the first hasn't answered by then (usual answer: ~1-1.5s). */
const LLM_HEDGE_MS = Number(process.env.LLM_HEDGE_MS) || 1500;
/** After a quota/rate-limit error, skip the LLM for a while so fallback turns stay instant. */
const LLM_COOLDOWN_MS = 60_000;
let llmDownUntil = 0;

const providerOptions = { google: { ...fastGoogleOptions.google, safetySettings: SAFETY_SETTINGS } };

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

/** An LLM call under the turn's rules: needs a key, skipped during a rate-limit cooldown, hedged. */
async function callLlm<T>(run: (signal: AbortSignal) => Promise<T>): Promise<{ value: T; info: string }> {
  if (!hasGeminiKey()) throw new Error("no GEMINI_API_KEY");
  if (Date.now() < llmDownUntil) throw new Error("LLM cooling down after a quota/rate-limit error");
  const started = Date.now();
  try {
    const { value, attempts, winner } = await hedged(run, { hedgeAfterMs: LLM_HEDGE_MS, timeoutMs: LLM_TIMEOUT_MS });
    return { value, info: `${Date.now() - started}ms${attempts > 1 ? `, hedged (attempt ${winner} won)` : ""}` };
  } catch (err) {
    if (/quota|rate.?limit|429|RESOURCE_EXHAUSTED/i.test(errorText(err))) llmDownUntil = Date.now() + LLM_COOLDOWN_MS;
    throw err;
  }
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const firstLine = (err: unknown) => errorText(err).split("\n")[0].slice(0, 160);

/** What the workflow returns: the response plus the trace. */
export type TurnOutcome =
  { kind: "response"; response: TurnResponse; trace?: TurnTrace } | { kind: "error"; message: string; status: number };

/** Timing and outcome of each step, for the trace view. */
export interface TurnTrace {
  grader: string;
  persona: string;
  confidence: number | null;
  citations: { start: number; end: number }[];
}

interface TurnContext {
  /** The request after cleaning and pre-screening. */
  req: TurnRequest;
  pack: StudyPack;
  conceptIndex: number;
  turn: number;
  decideBase: Omit<DecideInput, "score">;
  /** Moves the decide step can reach this turn for some score: only these replies are written. */
  possible: TurnMove[];
  misconception: string | null;
  previousScores: number[];
  studentTexts: string[];
}

interface GradeResult {
  grade: TurnResponse["grade"];
  confidence: number | null;
  citations: { start: number; end: number }[];
  source: string;
}

type Replies = Partial<Record<"naiveQuestion" | "plantedMistake" | "understood" | "complete", string>>;

interface PersonaResult {
  replies: Replies;
  source: string;
}

function observe(ctx: RequestContext, step: string) {
  const fn = ctx.get("observe") as ((s: string) => void) | undefined;
  fn?.(step);
}
// The app passes the session's db; runs started from Mastra Studio fall back to the guest db, so
// nothing they log is saved.
const dbOf = (ctx: RequestContext) => (ctx.get("db") as Db | undefined) ?? getGuestDb();

const conversation = (c: TurnContext) => [
  ...c.req.history.slice(-8).map((m) => `${m.role === "student" ? "Classmate" : "You"}: ${m.text}`),
  `Classmate (just now): ${c.req.studentText}`,
];

const screen = createStep({
  id: "screen",
  description: "Guardrails: clean the student's words, refuse in character if they're unsafe or off-topic.",
  inputSchema: z.object({ req: z.custom<TurnRequest>(), pack: z.custom<StudyPack>(), conceptIndex: z.number() }),
  outputSchema: z.custom<TurnContext>(),
  execute: async ({ inputData, requestContext, bail }) => {
    observe(requestContext, "Input guard");
    const { pack, conceptIndex } = inputData;
    const concept = pack.concepts[conceptIndex];
    const next = pack.concepts[conceptIndex + 1] ?? null;
    const { req, refused } = prescreenTurn(inputData.req, pack, concept);
    if (!req.studentText) {
      return bail({ kind: "error", message: "studentText is required", status: 400 } satisfies TurnOutcome);
    }
    if (refused) {
      console.warn(`[screen] turn input refused: ${refused}`); // reason only: never log what they said
      return bail({ kind: "response", response: refusalResponse(refused, concept, req) } satisfies TurnOutcome);
    }

    const events = await dbOf(requestContext).getSessionEvents(req.sessionId);
    const progress = conceptProgress(events, req.sessionId, concept.id);
    const turn = progress.turnsSoFar + 1;
    const decideBase: Omit<DecideInput, "score"> = {
      conceptIndex,
      isLastConcept: !next,
      turnInConcept: turn,
      mistakesPlantedInConcept: progress.mistakesResolved + (req.pendingMistake ? 1 : 0),
      pendingMistake: req.pendingMistake,
      hasMisconceptions: concept.misconceptions.length > 0,
    };
    return {
      req,
      pack,
      conceptIndex,
      turn,
      decideBase,
      possible: [...new Set([0, 0.5, 1].map((score) => decide({ ...decideBase, score })))],
      misconception: concept.misconceptions[0] ?? null,
      previousScores: events
        .filter((e) => e.conceptId === concept.id && e.eventType === "explained")
        .map((e) => e.score),
      studentTexts: [...req.history.filter((m) => m.role === "student").map((m) => m.text), req.studentText],
    } satisfies TurnContext;
  },
});

const librarian = createStep({
  id: "librarian",
  description: "Find what the lecture actually said about the student's words (search_lecture, no LLM).",
  inputSchema: z.custom<TurnContext>(),
  outputSchema: z.custom<TurnContext & { evidence: LectureHit[] }>(),
  execute: async ({ inputData: c, requestContext }) => {
    observe(requestContext, "Librarian");
    const concept = c.pack.concepts[c.conceptIndex];
    let evidence = searchLecture(c.pack, c.req.studentText, { conceptId: concept.id, limit: 3 });
    // "yeah" or "I don't know" matches nothing: show the grader the topic's core passages instead.
    if (!evidence.length) evidence = searchLecture(c.pack, `${concept.name} ${concept.summary}`, { limit: 2 });
    return { ...c, evidence };
  },
});

const statusEnum = z.enum(["covered", "missing", "wrong"]);
type GraderOut = {
  statuses: z.infer<typeof statusEnum>[];
  caughtMistake?: boolean;
  confidence?: number;
  evidence?: number[];
};

const grade = createStep({
  id: "grade",
  description: "Grader agent: fact-by-fact grade with a confidence and the lecture passages it relied on.",
  inputSchema: librarian.outputSchema,
  outputSchema: z.custom<GradeResult>(),
  execute: async ({ inputData: c, requestContext }): Promise<GradeResult> => {
    observe(requestContext, "Grader");
    const concept = c.pack.concepts[c.conceptIndex];
    const pending = c.req.pendingMistake;
    const prompt = [
      `LECTURE: ${c.pack.title}`,
      `CURRENT TOPIC: ${concept.name}`,
      `KEY FACTS (return one status per fact, in this order):`,
      ...concept.keyFacts.map((f, i) => `${i + 1}. ${f}`),
      pending ? `PENDING PLANTED MISTAKE (said to them last turn): "${pending}"` : `PENDING PLANTED MISTAKE: none`,
      ``,
      `LECTURE EXCERPTS:`,
      ...(c.evidence.length
        ? c.evidence.map((h, i) => `[${i + 1}] ${formatTime(h.start)}-${formatTime(h.end)}: ${h.text}`)
        : ["(none)"]),
      ``,
      `CONVERSATION SO FAR ON THIS TOPIC (only Classmate lines count):`,
      ...conversation(c),
    ].join("\n");
    const schema = z.object({
      statuses: z.array(statusEnum).describe(`exactly ${concept.keyFacts.length} items: one per key fact, in order`),
      ...(pending ? { caughtMistake: z.boolean() } : {}),
      confidence: z.number().describe("0 to 1"),
      evidence: z.array(z.number().int()).describe("numbers of the excerpts the grade relied on"),
    });

    try {
      const { value: out, info } = await callLlm(async (signal) => {
        const res = await graderAgent.generate(prompt, {
          structuredOutput: { schema },
          modelSettings: { temperature: 0 },
          providerOptions,
          abortSignal: signal,
        });
        const o = res.object as GraderOut | undefined;
        if (!o?.statuses) throw new Error("grader returned no structured output");
        return o;
      });
      const factStatuses = concept.keyFacts.map((fact, i) => ({ fact, status: out.statuses[i] ?? "missing" }));
      const citations = [...new Set(out.evidence ?? [])]
        .map((n) => c.evidence[n - 1])
        .filter(Boolean)
        .map((h) => ({ start: h.start, end: h.end }));
      return {
        grade: {
          factStatuses,
          score: scoreOf(factStatuses),
          caughtMistake: pending ? out.caughtMistake === true : null,
        },
        confidence: typeof out.confidence === "number" ? Math.min(1, Math.max(0, out.confidence)) : null,
        citations,
        source: `llm ${info}`,
      };
    } catch (err) {
      console.warn("[turn] grader unavailable, using keyword grading:", firstLine(err));
      return {
        grade: heuristicGrade(concept, c.studentTexts, pending, c.req.studentText),
        confidence: null,
        citations: [],
        source: "keyword fallback",
      };
    }
  },
});

/** Compact output: only the replies this turn can use. */
function replySchema(moves: TurnMove[]) {
  const r: Record<string, z.ZodString> = {};
  if (moves.includes("naive_question")) r.naiveQuestion = z.string();
  if (moves.includes("planted_mistake")) r.plantedMistake = z.string();
  if (moves.includes("understood")) r.understood = z.string();
  if (moves.includes("session_complete")) r.complete = z.string();
  return z.object({ replies: z.object(r) });
}

/** A random mood per turn, so Clueless doesn't sound the same every time. */
export const MOODS = [
  "curious: genuinely intrigued, asking the obvious beginner thing",
  "sceptical: politely unconvinced, wants a reason or an example",
  "excited: something just half-clicked and you're into it",
  "comparing: relate their words to something from everyday life and check if that's right",
  "muddled: you've slightly tangled up what they said and want it untangled",
  "dramatic: mock-overwhelmed by how much you missed, but keen",
];

const persona = createStep({
  id: "persona",
  description: "Clueless agent: an in-character reply for every move the turn could end up making.",
  inputSchema: librarian.outputSchema,
  outputSchema: z.custom<PersonaResult>(),
  execute: async ({ inputData: c, requestContext }): Promise<PersonaResult> => {
    observe(requestContext, "Clueless");
    const concept = c.pack.concepts[c.conceptIndex];
    const next = c.pack.concepts[c.conceptIndex + 1] ?? null;
    const prompt = [
      `LECTURE: ${c.pack.title}`,
      `CURRENT TOPIC: ${concept.name}`,
      `KEY FACTS (never say one the classmate hasn't said):`,
      ...concept.keyFacts.map((f, i) => `${i + 1}. ${f}`),
      c.req.pendingMistake
        ? `PENDING PLANTED MISTAKE (you said this last turn): "${c.req.pendingMistake}"`
        : `PENDING PLANTED MISTAKE: none`,
      c.possible.includes("planted_mistake") && c.misconception
        ? `MISCONCEPTION TO PLANT if asked: "${c.misconception}"`
        : "",
      next ? `NEXT TOPIC: ${next.name}` : "",
      `MOOD THIS TURN: ${MOODS[Math.floor(Math.random() * MOODS.length)]}`,
      ``,
      `CONVERSATION SO FAR ON THIS TOPIC:`,
      ...conversation(c),
      ``,
      `Write replies for: ${c.possible.join(", ")}.`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      const { value, info } = await callLlm(async (signal) => {
        const res = await cluelessAgent.generate(prompt, {
          structuredOutput: { schema: replySchema(c.possible) },
          // Higher than the grader's 0: wording should vary, and the leak guard checks every reply.
          modelSettings: { temperature: 0.9 },
          providerOptions,
          abortSignal: signal,
        });
        const o = res.object as { replies?: Replies } | undefined;
        if (!o?.replies) throw new Error("persona returned no structured output");
        return o.replies;
      });
      return { replies: value, source: `llm ${info}` };
    } catch (err) {
      console.warn("[turn] persona unavailable, using template replies:", firstLine(err));
      return { replies: {}, source: "template fallback" };
    }
  },
});

const respond = createStep({
  id: "respond",
  description: "Pick the move from the grade (plain TS), keep the reply from leaking unsaid facts, log events.",
  inputSchema: z.object({ grade: grade.outputSchema, persona: persona.outputSchema }),
  outputSchema: z.custom<TurnOutcome>(),
  execute: async ({ inputData, getStepResultAsync, requestContext }): Promise<TurnOutcome> => {
    observe(requestContext, "Supervisor");
    const c = await getStepResultAsync(librarian);
    const g = inputData.grade as GradeResult;
    const { replies, source: personaSource } = inputData.persona as PersonaResult;
    const { req, pack } = c;
    const concept = pack.concepts[c.conceptIndex];
    const next = pack.concepts[c.conceptIndex + 1] ?? null;

    const move = decide({ ...c.decideBase, score: g.grade.score });
    const plantedMistake = move === "planted_mistake" ? c.misconception : null;

    const fallbackReply: Record<CoreTurnMove, string> = {
      naive_question:
        concept.naiveQuestions[(c.turn - 1) % Math.max(1, concept.naiveQuestions.length)] ??
        "Wait, how does that work?",
      planted_mistake: plantLine(c.misconception ?? ""),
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
    observe(requestContext, "Output guard");
    if (leaksMissingFact(reply, g.grade)) {
      reply = clampReply(fallbackReply[move]);
      if (llmReply && move === "naive_question") {
        try {
          const replacement = await cluelessAgent.generate(
            `Ask one short follow-up about the student's own words without supplying any facts. Student said: ${JSON.stringify(req.studentText)}`,
            {
              structuredOutput: { schema: z.object({ question: z.string() }) },
              providerOptions,
              abortSignal: AbortSignal.timeout(2000),
            },
          );
          const question = clampReply(replacement.object?.question ?? "");
          if (question.endsWith("?") && !leaksMissingFact(question, g.grade)) reply = question;
        } catch {
          /* use the lecture's fallback question */
        }
      }
      if (leaksMissingFact(reply, g.grade)) reply = "Can you explain that part in your own words?";
    }

    const db = dbOf(requestContext);
    const adjustments = req.sessionId.startsWith("acct-")
      ? await coach(req, concept, g.grade, g.confidence, c.previousScores, move).catch(whileMigrating(null))
      : null;
    const chosen = adjustments?.move ?? move;
    if (adjustments) {
      reply = clampReply(
        adjustments.move === "planted_mistake"
          ? adjustments.reply + " " + plantLine(c.misconception ?? "").replace(/^Oh I get it! /, "")
          : adjustments.reply,
      );
      if (leaksMissingFact(reply, g.grade)) reply = "Could you try another example in your own words?";
    }
    if (adjustments?.reviewedScore !== undefined) g.grade.score = adjustments.reviewedScore;
    if (
      chosen !== "paused_for_ta" &&
      !(adjustments?.reviewedScore !== undefined && req.studentText === "Check TA guidance")
    )
      for (const e of eventsForTurn({
        sessionId: req.sessionId,
        userId: req.userId,
        lectureId: pack.lectureId,
        conceptId: concept.id,
        grade: g.grade,
        move: chosen,
        pendingMistake: req.pendingMistake,
      })) {
        await db.logTeachEvent(e);
      }

    const cites = g.citations.map((t) => formatTime(t.start)).join(", ");
    const confidence = g.confidence === null ? "" : `, confidence ${g.confidence.toFixed(2)}`;
    console.log(
      `[turn] ${chosen} (grader: ${g.source}${confidence}${cites ? `, cites ${cites}` : ""}; persona: ${personaSource})`,
    );
    return {
      kind: "response",
      response: {
        reply,
        move: chosen,
        reviewId: adjustments?.reviewId,
        conceptId: concept.id,
        nextConceptId: chosen === "understood" && next ? next.id : null,
        plantedMistake: chosen === "planted_mistake" ? plantedMistake : null,
        grade: g.grade,
      },
      trace: { grader: g.source, persona: personaSource, confidence: g.confidence, citations: g.citations },
    };
  },
});

/** The Mastra workflow definition. */
export const turnWorkflow = createWorkflow({
  id: "turn",
  description: "One teaching turn: guardrails, lecture lookup, grader and Clueless in parallel, then the move.",
  inputSchema: screen.inputSchema,
  outputSchema: z.custom<TurnOutcome>(),
})
  .then(screen)
  .then(librarian)
  .parallel([grade, persona])
  .then(respond)
  .commit();
