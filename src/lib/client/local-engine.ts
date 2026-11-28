// On-device Clueless: runs the whole teach loop for any cached study pack with no network.
// Powers both mock mode (demo pack) and offline mode. Grading is a keyword heuristic, so it's
// rougher than the real LLM grader, but the decide rules match the server:
// always plant on concept 1, max 1 mistake and 4 turns per concept.
import {
  MAX_TURNS_PER_CONCEPT,
  masteryStatus,
  type GapReport,
  type Session,
  type StudyPack,
  type TeachEvent,
  type TurnRequest,
  type TurnResponse,
} from "@/shared/contract";

interface LocalState {
  lectureId: string;
  events: TeachEvent[];
  turns: Record<string, number>;
  planted: string[];
}

// localStorage in the browser, a Map in tests.
const mem = new Map<string, string>();
const hasLS = () => typeof localStorage !== "undefined";
const key = (sessionId: string) => `clueless:local:${sessionId}`;

function load(sessionId: string): LocalState | null {
  try {
    const raw = hasLS() ? localStorage.getItem(key(sessionId)) : (mem.get(key(sessionId)) ?? null);
    return raw ? (JSON.parse(raw) as LocalState) : null;
  } catch {
    return null;
  }
}

function save(sessionId: string, s: LocalState) {
  const raw = JSON.stringify(s);
  try {
    if (hasLS()) localStorage.setItem(key(sessionId), raw);
    else mem.set(key(sessionId), raw);
  } catch {
    /* storage full: the session still works in memory for this turn */
  }
}

export const isLocalSession = (sessionId: string) => sessionId.startsWith("local-");

export function localSessionLectureId(sessionId: string): string | null {
  return load(sessionId)?.lectureId ?? null;
}

export function localCreateSession(userId: string, lectureId: string): Session {
  const sessionId = `local-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
  save(sessionId, { lectureId, events: [], turns: {}, planted: [] });
  return { sessionId, userId, lectureId, createdAt: new Date().toISOString() };
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);

/** A fact counts as covered when enough of its meaningful words were said. */
export function factCovered(fact: string, text: string): boolean {
  const said = words(text);
  const keyWords = [...words(fact)].filter((w) => w.length > 3);
  if (keyWords.length === 0) return false;
  return keyWords.filter((w) => said.has(w)).length / keyWords.length >= 0.4;
}

export function looksLikeCorrection(text: string): boolean {
  return /\b(no|nope|not|wrong|actually|incorrect|isn'?t|doesn'?t|don'?t|never)\b/i.test(text);
}

export function localTurn(pack: StudyPack, req: TurnRequest): TurnResponse {
  const state = load(req.sessionId) ?? { lectureId: pack.lectureId, events: [], turns: {}, planted: [] };
  const concepts = pack.concepts;
  const idx = Math.max(0, concepts.findIndex((c) => c.id === req.conceptId));
  const concept = concepts[idx];
  const next = concepts[idx + 1] ?? null;

  const turns = (state.turns[concept.id] ?? 0) + 1;
  state.turns[concept.id] = turns;

  const allText = [...req.history.filter((m) => m.role === "student").map((m) => m.text), req.studentText].join(" ");
  const factStatuses = concept.keyFacts.map((fact) => ({
    fact,
    status: factCovered(fact, allText) ? ("covered" as const) : ("missing" as const),
  }));
  const score = factStatuses.length ? factStatuses.filter((f) => f.status === "covered").length / factStatuses.length : 0;
  const caughtMistake = req.pendingMistake ? looksLikeCorrection(req.studentText) : null;
  const grade = { factStatuses, score, caughtMistake };

  const base = {
    time: new Date().toISOString(),
    sessionId: req.sessionId,
    userId: req.userId,
    lectureId: pack.lectureId,
    conceptId: concept.id,
    score,
  };
  const log = (e: Partial<TeachEvent> & Pick<TeachEvent, "eventType">) => state.events.push({ ...base, ...e });

  log({ eventType: "explained" });
  if (caughtMistake === true) log({ eventType: "caught_mistake", detail: req.pendingMistake! });
  if (caughtMistake === false) log({ eventType: "fell_for_mistake", detail: req.pendingMistake! });

  const respond = (r: Omit<TurnResponse, "conceptId" | "grade">): TurnResponse => {
    save(req.sessionId, state);
    return { ...r, conceptId: concept.id, grade };
  };

  // Decide (plain TS): plant on the first turn of concept 1, or on turn 2+ of later concepts when doing well.
  const shouldPlant =
    !req.pendingMistake &&
    concept.misconceptions.length > 0 &&
    !state.planted.includes(concept.id) &&
    turns < MAX_TURNS_PER_CONCEPT &&
    (idx === 0 || (turns >= 2 && score >= 0.5));

  if (shouldPlant) {
    state.planted.push(concept.id);
    const m = concept.misconceptions[0];
    return respond({
      reply: `Oh I get it! So basically, ${m.charAt(0).toLowerCase()}${m.slice(1)}.`,
      move: "planted_mistake",
      nextConceptId: null,
      plantedMistake: m,
    });
  }

  if (score >= 0.75 || turns >= MAX_TURNS_PER_CONCEPT) {
    for (const f of factStatuses.filter((f) => f.status === "missing")) log({ eventType: "missed_fact", detail: f.fact });
    log({ eventType: "understood" });
    if (!next) {
      return respond({
        reply: `Okay, I think I actually get ${pack.title.toLowerCase()} now. Thanks!`,
        move: "session_complete",
        nextConceptId: null,
        plantedMistake: null,
      });
    }
    return respond({
      reply: `Ahh, that makes sense now. So what's the deal with ${next.name.toLowerCase()}?`,
      move: "understood",
      nextConceptId: next.id,
      plantedMistake: null,
    });
  }

  const qs = concept.naiveQuestions.length ? concept.naiveQuestions : ["Wait, can you say that another way?"];
  return respond({
    reply: qs[(turns - 1) % qs.length],
    move: "naive_question",
    nextConceptId: null,
    plantedMistake: null,
  });
}

export function localReport(pack: StudyPack, sessionId: string): GapReport {
  const state = load(sessionId);
  const events = state?.events ?? [];
  return {
    sessionId,
    lectureId: pack.lectureId,
    mistakesPlanted: state?.planted.length ?? 0,
    mistakesCaught: events.filter((e) => e.eventType === "caught_mistake").length,
    concepts: pack.concepts.map((c) => {
      const ev = events.filter((e) => e.conceptId === c.id);
      const explained = ev.filter((e) => e.eventType === "explained");
      let mastery = explained.length ? Math.max(...explained.map((e) => e.score)) : 0;
      if (ev.some((e) => e.eventType === "fell_for_mistake")) mastery = Math.max(0, mastery - 0.25);
      const finished = ev.some((e) => e.eventType === "understood");
      const gaps = finished
        ? ev.filter((e) => e.eventType === "missed_fact" || e.eventType === "fell_for_mistake").map((e) => e.detail!)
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
