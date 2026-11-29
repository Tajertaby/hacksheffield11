// The whole teach loop running in the browser: used offline and in mock mode. It grades with
// keywords instead of the model, so it's simpler, but the student can keep practising with no
// connection.

import type { GapReport, Session, StudyPack, TeachEvent, TurnMove, TurnRequest, TurnResponse } from "@/shared/contract";
import { buildGapReport, conceptProgress, decide, eventsForTurn, heuristicGrade, plantLine } from "@/shared/engine";
import { prescreenTurn, refusalResponse } from "@/guardrails/screen";

interface LocalState {
  lectureId: string;
  events: TeachEvent[];
}

// sessionStorage in the browser (cleared when the tab closes, so offline sessions aren't saved), a Map in tests.
const mem = new Map<string, string>();
const hasLS = () => typeof sessionStorage !== "undefined";
const key = (sessionId: string) => `clueless:local:${sessionId}`;

function load(sessionId: string): LocalState | null {
  const cached = mem.get(key(sessionId));
  if (cached) return JSON.parse(cached) as LocalState;
  try {
    const raw = hasLS() ? sessionStorage.getItem(key(sessionId)) : null;
    return raw ? (JSON.parse(raw) as LocalState) : null;
  } catch {
    return null;
  }
}

function save(sessionId: string, s: LocalState) {
  const raw = JSON.stringify(s);
  try {
    if (hasLS()) {
      sessionStorage.setItem(key(sessionId), raw);
      mem.delete(key(sessionId));
    } else mem.set(key(sessionId), raw);
  } catch {
    mem.set(key(sessionId), raw);
  }
}

/** True for sessions graded on the device. */
export const isLocalSession = (sessionId: string) => sessionId.startsWith("local-");

/** Which lecture a device session belongs to. */
export function localSessionLectureId(sessionId: string): string | null {
  return load(sessionId)?.lectureId ?? null;
}

/** Starts a session on the device. */
export function localCreateSession(userId: string, lectureId: string): Session {
  const sessionId = `local-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
  save(sessionId, { lectureId, events: [] });
  return { sessionId, userId, lectureId, createdAt: new Date().toISOString() };
}

/** Templated replies: the on-device engine has no LLM. Kept to Clueless's 2-short-sentence rule. */
function templateReply(move: TurnMove, pack: StudyPack, idx: number, turn: number, plant: string | null): string {
  const concept = pack.concepts[idx];
  const next = pack.concepts[idx + 1];
  if (move === "planted_mistake" && plant) return plantLine(plant);
  if (move === "understood" && next)
    return `Ahh, that makes sense now. So what's the deal with ${next.name.toLowerCase()}?`;
  if (move === "session_complete") return `Okay, I think I actually get ${pack.title.toLowerCase()} now. Thanks!`;
  const qs = concept.naiveQuestions.length ? concept.naiveQuestions : ["Wait, can you say that another way?"];
  return qs[(turn - 1) % qs.length];
}

/** Grades a turn on the device and picks Clueless's move with the same rules as the server. */
export function localTurn(pack: StudyPack, rawReq: TurnRequest): TurnResponse {
  const state = load(rawReq.sessionId) ?? { lectureId: pack.lectureId, events: [] };
  const idx = Math.max(
    0,
    pack.concepts.findIndex((c) => c.id === rawReq.conceptId),
  );
  const concept = pack.concepts[idx];
  const next = pack.concepts[idx + 1] ?? null;

  // Same pre-screening as the server, so offline mode refuses the same things.
  const { req, refused } = prescreenTurn(rawReq, pack, concept);
  if (refused) return refusalResponse(refused, concept, req);

  const progress = conceptProgress(state.events, req.sessionId, concept.id);
  const turn = progress.turnsSoFar + 1;
  const studentTexts = [...req.history.filter((m) => m.role === "student").map((m) => m.text), req.studentText];
  const grade = heuristicGrade(concept, studentTexts, req.pendingMistake, req.studentText);
  const planted = progress.mistakesResolved + (req.pendingMistake ? 1 : 0);

  const move = decide({
    conceptIndex: idx,
    isLastConcept: !next,
    turnInConcept: turn,
    score: grade.score,
    mistakesPlantedInConcept: planted,
    pendingMistake: req.pendingMistake,
    hasMisconceptions: concept.misconceptions.length > 0,
  });
  const plantedMistake = move === "planted_mistake" ? concept.misconceptions[0] : null;

  const result: TurnResponse = {
    reply: templateReply(move, pack, idx, turn, plantedMistake),
    move,
    conceptId: concept.id,
    nextConceptId: move === "understood" && next ? next.id : null,
    plantedMistake,
    grade,
  };
  rememberTurn(pack.lectureId, req, result);
  return result;
}

/** Keeps a copy of an online turn, so the session can carry on offline if the connection drops. */
export function rememberTurn(lectureId: string, req: TurnRequest, response: TurnResponse) {
  const state = load(req.sessionId) ?? { lectureId, events: [] };
  state.events.push(
    ...eventsForTurn({
      sessionId: req.sessionId,
      userId: req.userId,
      lectureId,
      conceptId: response.conceptId,
      grade: response.grade,
      move: response.move,
      pendingMistake: req.pendingMistake,
    }),
  );
  save(req.sessionId, state);
}

/** Builds the gap report on the device. */
export function localReport(pack: StudyPack, sessionId: string): GapReport {
  return buildGapReport(pack, sessionId, load(sessionId)?.events ?? []);
}
