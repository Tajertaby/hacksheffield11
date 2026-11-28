// In-browser mock of the API, driven by the demo pack. Used when NEXT_PUBLIC_MOCK_API=true.
// It mirrors the real decide rules: plant on concept 1, max 1 mistake and 4 turns per concept.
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
import { demoPack } from "@/shared/fixtures/demo-pack";

const events: TeachEvent[] = [];
const turnsByConcept = new Map<string, number>();
const plantedByConcept = new Set<string>();

// Persist mock state per tab so a page refresh (e.g. on the report page) keeps the session.
const STORE_KEY = "clueless:mock";
const store = typeof sessionStorage === "undefined" ? null : sessionStorage;
function save() {
  store?.setItem(STORE_KEY, JSON.stringify({ events, turns: [...turnsByConcept], planted: [...plantedByConcept] }));
}
(function load() {
  try {
    const raw = store?.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as { events: TeachEvent[]; turns: [string, number][]; planted: string[] };
    events.push(...s.events);
    s.turns.forEach(([k, v]) => turnsByConcept.set(k, v));
    s.planted.forEach((k) => plantedByConcept.add(k));
  } catch {
    /* ignore corrupt state */
  }
})();

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);

function factCovered(fact: string, text: string): boolean {
  const said = words(text);
  const key = [...words(fact)].filter((w) => w.length > 3);
  if (key.length === 0) return false;
  return key.filter((w) => said.has(w)).length / key.length >= 0.4;
}

function looksLikeCorrection(text: string): boolean {
  return /\b(no|not|wrong|actually|incorrect|isn'?t|doesn'?t|don'?t)\b/i.test(text);
}

export function mockGetStudyPack(lectureId: string): StudyPack | null {
  return lectureId === demoPack.lectureId ? demoPack : null;
}

export function mockCreateSession(userId: string, lectureId: string): Session {
  events.length = 0;
  turnsByConcept.clear();
  plantedByConcept.clear();
  save();
  return { sessionId: `mock-${Date.now()}`, userId, lectureId, createdAt: new Date().toISOString() };
}

export function mockTurn(req: TurnRequest): TurnResponse {
  const concepts = demoPack.concepts;
  const idx = concepts.findIndex((c) => c.id === req.conceptId);
  const concept = concepts[idx];
  const next = concepts[idx + 1] ?? null;

  const turns = (turnsByConcept.get(concept.id) ?? 0) + 1;
  turnsByConcept.set(concept.id, turns);

  const allText = [...req.history.filter((m) => m.role === "student").map((m) => m.text), req.studentText].join(" ");
  const factStatuses = concept.keyFacts.map((fact) => ({
    fact,
    status: factCovered(fact, allText) ? ("covered" as const) : ("missing" as const),
  }));
  const score = factStatuses.filter((f) => f.status === "covered").length / factStatuses.length;
  const caughtMistake = req.pendingMistake ? looksLikeCorrection(req.studentText) : null;

  const now = new Date().toISOString();
  const base = { time: now, sessionId: req.sessionId, userId: req.userId, lectureId: req.lectureId, conceptId: concept.id, score };
  events.push({ ...base, eventType: "explained" });
  if (caughtMistake === true) events.push({ ...base, eventType: "caught_mistake", detail: req.pendingMistake! });
  if (caughtMistake === false) events.push({ ...base, eventType: "fell_for_mistake", detail: req.pendingMistake! });

  const grade = { factStatuses, score, caughtMistake };
  queueMicrotask(save); // after this turn's events are pushed

  // Decide (plain TS): plant on the first turn of concept 1, or on turn 2 of later concepts when doing well.
  const shouldPlant =
    !req.pendingMistake &&
    !plantedByConcept.has(concept.id) &&
    turns < MAX_TURNS_PER_CONCEPT &&
    (idx === 0 || (turns >= 2 && score >= 0.5));

  if (shouldPlant) {
    plantedByConcept.add(concept.id);
    const mistake = concept.misconceptions[0];
    return { reply: `Oh I get it! So basically, ${mistake.charAt(0).toLowerCase()}${mistake.slice(1)}.`, move: "planted_mistake", conceptId: concept.id, nextConceptId: null, plantedMistake: mistake, grade };
  }

  const done = score >= 0.75 || turns >= MAX_TURNS_PER_CONCEPT;
  if (done) {
    for (const f of factStatuses.filter((f) => f.status === "missing")) {
      events.push({ ...base, eventType: "missed_fact", detail: f.fact });
    }
    events.push({ ...base, eventType: "understood" });
    if (!next) {
      return { reply: "Okay, I think I actually get hash maps now. Thanks!", move: "session_complete", conceptId: concept.id, nextConceptId: null, plantedMistake: null, grade };
    }
    return { reply: `Ahh, that makes sense now. So what's the deal with ${next.name.toLowerCase()}?`, move: "understood", conceptId: concept.id, nextConceptId: next.id, plantedMistake: null, grade };
  }

  const q = concept.naiveQuestions[(turns - 1) % concept.naiveQuestions.length];
  return { reply: q, move: "naive_question", conceptId: concept.id, nextConceptId: null, plantedMistake: null, grade };
}

export function mockGetReport(sessionId: string): GapReport {
  const mine = events.filter((e) => e.sessionId === sessionId);
  return {
    sessionId,
    lectureId: demoPack.lectureId,
    mistakesPlanted: plantedByConcept.size,
    mistakesCaught: mine.filter((e) => e.eventType === "caught_mistake").length,
    concepts: demoPack.concepts.map((c) => {
      const ev = mine.filter((e) => e.conceptId === c.id);
      const explained = ev.filter((e) => e.eventType === "explained");
      let mastery = explained.length ? Math.max(...explained.map((e) => e.score)) : 0;
      if (ev.some((e) => e.eventType === "fell_for_mistake")) mastery = Math.max(0, mastery - 0.25);
      const lastUnderstood = [...ev].reverse().find((e) => e.eventType === "understood");
      const gaps = lastUnderstood
        ? ev.filter((e) => e.eventType === "missed_fact" || e.eventType === "fell_for_mistake").map((e) => e.detail!)
        : c.keyFacts;
      return { conceptId: c.id, name: c.name, mastery, status: masteryStatus(mastery), gaps, rewatch: { tStart: c.tStart, tEnd: c.tEnd } };
    }),
  };
}
