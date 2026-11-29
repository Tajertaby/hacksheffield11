// The decision rules for a turn, shared by the server and the offline engine so Clueless behaves
// the same either way: when to ask, when to plant a mistake, when to move on, and how the report is
// built.

import {
  MAX_MISTAKES_PER_CONCEPT,
  MAX_TURNS_PER_CONCEPT,
  masteryStatus,
  type Concept,
  type FactStatus,
  type GapReport,
  type StudyPack,
  type TeachEvent,
  type CoreTurnMove,
  type TurnMove,
} from "./contract";

/** Coverage needed to move on to the next concept. */
export const UNDERSTOOD_THRESHOLD = 0.75;
/** Mastery penalty for letting a planted mistake slide. */
export const FELL_FOR_MISTAKE_PENALTY = 0.25;

/** What the rules need to choose the next move. */
export interface DecideInput {
  conceptIndex: number; // 0-based position in the pack
  isLastConcept: boolean;
  turnInConcept: number; // 1-based, including this turn
  score: number; // 0..1 coverage of key facts so far in this concept
  mistakesPlantedInConcept: number;
  pendingMistake: string | null; // a mistake was planted last turn and is being answered now
  hasMisconceptions: boolean;
}

/**
 * The decide step: plain TypeScript, never the LLM, so the demo is predictable.
 * - Always plant on concept 1 (first turn), max 1 mistake per concept.
 * - On later concepts, plant once the student is doing well (turn 2+, score >= 0.5).
 * - Move on when coverage >= 0.75 or after 4 turns.
 */
export function decide(i: DecideInput): CoreTurnMove {
  const canPlant =
    i.hasMisconceptions &&
    !i.pendingMistake &&
    i.mistakesPlantedInConcept < MAX_MISTAKES_PER_CONCEPT &&
    i.turnInConcept < MAX_TURNS_PER_CONCEPT;
  if (canPlant && (i.conceptIndex === 0 || (i.turnInConcept >= 2 && i.score >= 0.5))) return "planted_mistake";

  if (i.score >= UNDERSTOOD_THRESHOLD || i.turnInConcept >= MAX_TURNS_PER_CONCEPT) {
    return i.isLastConcept ? "session_complete" : "understood";
  }
  return "naive_question";
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);

/** A fact counts as covered when enough of its meaningful words were said. */
export function factCovered(fact: string, text: string): boolean {
  const said = words(text);
  const keyWords = [...words(fact)].filter((w) => w.length > 3);
  if (keyWords.length === 0) return false;
  return keyWords.filter((w) => said.has(w)).length / keyWords.length >= 0.4;
}

/** Hedges like "not sure" or "don't know" contain a negation but aren't corrections. */
const HEDGES =
  /\b(?:i'?m |i am )?(?:not (?:really |too |totally )?(?:sure|certain)|don'?t (?:really )?(?:know|remember|recall|get it|understand)|no idea)\b/gi;

/**
 * Spots a student pushing back on a planted mistake, including hedged corrections like "I don't
 * think that's right".
 */
export function looksLikeCorrection(text: string): boolean {
  const withoutHedges = text.replace(HEDGES, " ");
  return /\b(no|nope|not|wrong|actually|incorrect|isn'?t|doesn'?t|don'?t|never)\b/i.test(withoutHedges);
}

/** Clueless's confident line for a planted misconception (fallback / offline wording). */
export function plantLine(misconception: string): string {
  const m = misconception.trim().replace(/[.!?]+$/, "");
  return `Oh I get it! So basically, ${m.charAt(0).toLowerCase()}${m.slice(1)}.`;
}

/** Keyword grading for when the model isn't available (offline, no key, or a timeout). */
export function heuristicGrade(
  concept: Concept,
  studentTexts: string[],
  pendingMistake: string | null,
  latest: string,
) {
  const all = studentTexts.join(" ");
  const factStatuses = concept.keyFacts.map((fact) => ({
    fact,
    status: (factCovered(fact, all) ? "covered" : "missing") as FactStatus,
  }));
  return {
    factStatuses,
    score: scoreOf(factStatuses),
    caughtMistake: pendingMistake ? looksLikeCorrection(latest) : null,
  };
}

/** Score = share of key facts covered. "wrong" counts as not covered. */
export function scoreOf(factStatuses: { status: FactStatus }[]): number {
  if (factStatuses.length === 0) return 0;
  return factStatuses.filter((f) => f.status === "covered").length / factStatuses.length;
}

/** Build a gap report from a session's teach events. Same rules on server and device. */
export function buildGapReport(pack: StudyPack, sessionId: string, events: TeachEvent[]): GapReport {
  const mine = events.filter((e) => e.sessionId === sessionId);
  const caught = mine.filter((e) => e.eventType === "caught_mistake").length;
  const fell = mine.filter((e) => e.eventType === "fell_for_mistake").length;
  return {
    sessionId,
    lectureId: pack.lectureId,
    mistakesPlanted: caught + fell, // every planted mistake is resolved on the next turn
    mistakesCaught: caught,
    concepts: pack.concepts.map((c) => {
      const ev = mine.filter((e) => e.conceptId === c.id);
      const explained = ev.filter((e) => e.eventType === "explained");
      let mastery = explained.length ? Math.max(...explained.map((e) => e.score)) : 0;
      if (ev.some((e) => e.eventType === "fell_for_mistake")) mastery = Math.max(0, mastery - FELL_FOR_MISTAKE_PENALTY);
      const finished = ev.some((e) => e.eventType === "understood");
      const gaps = finished
        ? [
            ...ev.filter((e) => e.eventType === "missed_fact").map((e) => e.detail ?? ""),
            ...ev.filter((e) => e.eventType === "fell_for_mistake").map((e) => `You let this slide: "${e.detail}"`),
          ].filter(Boolean)
        : c.keyFacts;
      return {
        conceptId: c.id,
        name: c.name,
        mastery,
        status: masteryStatus(mastery),
        gaps,
        rewatch: { tStart: c.tStart, tEnd: c.tEnd },
      };
    }),
  };
}

/** Turns taken and mistakes resolved for one idea in a session. */
export function conceptProgress(events: TeachEvent[], sessionId: string, conceptId: string) {
  const ev = events.filter((e) => e.sessionId === sessionId && e.conceptId === conceptId);
  return {
    turnsSoFar: ev.filter((e) => e.eventType === "explained").length,
    mistakesResolved: ev.filter((e) => e.eventType === "caught_mistake" || e.eventType === "fell_for_mistake").length,
  };
}

/** The teach events one turn produces. Same on server and device, so reports match. */
export function eventsForTurn(t: {
  sessionId: string;
  userId: string;
  lectureId: string;
  conceptId: string;
  grade: { factStatuses: { fact: string; status: FactStatus }[]; score: number; caughtMistake: boolean | null };
  move: TurnMove;
  pendingMistake: string | null;
  time?: string;
}): TeachEvent[] {
  const base = {
    time: t.time ?? new Date().toISOString(),
    sessionId: t.sessionId,
    userId: t.userId,
    lectureId: t.lectureId,
    conceptId: t.conceptId,
    score: t.grade.score,
  };
  const out: TeachEvent[] = [{ ...base, eventType: "explained" }];
  if (t.pendingMistake && t.grade.caughtMistake === true)
    out.push({ ...base, eventType: "caught_mistake", detail: t.pendingMistake });
  if (t.pendingMistake && t.grade.caughtMistake !== true)
    out.push({ ...base, eventType: "fell_for_mistake", detail: t.pendingMistake });
  if (t.move === "understood" || t.move === "session_complete") {
    for (const f of t.grade.factStatuses) {
      if (f.status !== "covered") out.push({ ...base, eventType: "missed_fact", detail: f.fact });
    }
    out.push({ ...base, eventType: "understood" });
  }
  return out;
}
