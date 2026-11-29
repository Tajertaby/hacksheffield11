// The contract between the frontend, the API and the agents. Every part of the app builds on these
// types, so changes need the whole team to agree.

/** An idea's id within a study pack. */
export type ConceptId = string;

/** The error body every route returns. */
export interface ApiError {
  error: { code: string; message: string };
}

/** A stretch of the lecture with start and end times in seconds. */
export interface TranscriptSegment {
  start: number; // seconds
  end: number; // seconds
  text: string;
}

/**
 * One idea in a lecture: what a student should say about it, the misconceptions Clueless can plant,
 * and where it is in the recording.
 */
export interface Concept {
  id: ConceptId;
  name: string;
  summary: string;
  keyFacts: string[];
  misconceptions: string[];
  naiveQuestions: string[];
  tStart: number; // seconds into the lecture
  tEnd: number;
}

/** A lecture ready to teach: transcript and ideas. */
export interface StudyPack {
  lectureId: string;
  title: string;
  durationSec: number;
  transcript: TranscriptSegment[];
  concepts: Concept[];
  createdAt: string; // ISO timestamp
}

/** One line of the teaching conversation. */
export interface ChatMessage {
  role: "student" | "clueless";
  text: string;
}

/** The moves the decision rules can make. */
export type CoreTurnMove = "naive_question" | "planted_mistake" | "understood" | "session_complete";

/** Every move, including coaching moves (hint, edge case, pause for a TA). */
export type TurnMove = CoreTurnMove | "edge_case" | "analogy_hint" | "paused_for_ta";

/** Whether the student covered, missed or got a key fact wrong. */
export type FactStatus = "covered" | "missing" | "wrong";

/**
 * The grade for one explanation: each fact's status, a score, and whether a planted mistake was
 * caught.
 */
export interface TurnGrade {
  confidence?: number | null;
  factStatuses: { fact: string; status: FactStatus }[];
  score: number; // 0..1
  caughtMistake: boolean | null; // null when no mistake was pending
}

/** One turn sent to the server. */
export interface TurnRequest {
  sessionId: string;
  userId: string;
  lectureId: string;
  conceptId: ConceptId;
  studentText: string;
  history: ChatMessage[];
  pendingMistake: string | null;
}

/** Clueless's reply, the move, and the grade. */
export interface TurnResponse {
  reviewId?: string;
  turnId?: string;
  citations?: { start: number; end: number }[];
  reply: string;
  move: TurnMove;
  conceptId: ConceptId;
  nextConceptId: ConceptId | null;
  plantedMistake: string | null;
  grade: TurnGrade;
  /** Set when the input was screened out (src/guardrails): nothing was graded or logged, and any
   *  pending mistake is still pending, so the client should keep it. */
  refused?: ScreenReason;
}

/** Why input was screened before reaching the model. */
export type ScreenReason = "self_harm" | "unsafe" | "manipulation" | "answer_request" | "off_topic";

/** What happened in a turn, as stored for reports and progress. */
export type TeachEventType = "explained" | "missed_fact" | "caught_mistake" | "fell_for_mistake" | "understood";

/** One event in the time series behind reports and progress. */
export interface TeachEvent {
  time: string; // ISO timestamp
  sessionId: string;
  userId: string;
  lectureId: string;
  conceptId: ConceptId;
  eventType: TeachEventType;
  score: number; // 0..1
  detail?: string;
}

/** Red, yellow or green for an idea. */
export type MasteryStatus = "red" | "yellow" | "green";

/** One idea in the gap report: mastery, missed facts, and where to rewatch. */
export interface ConceptReport {
  conceptId: ConceptId;
  name: string;
  mastery: number; // 0..1
  status: MasteryStatus;
  gaps: string[];
  rewatch: { tStart: number; tEnd: number };
}

/** The report at the end of a session. */
export interface GapReport {
  sessionId: string;
  lectureId: string;
  mistakesPlanted: number;
  mistakesCaught: number;
  concepts: ConceptReport[];
}

/** A teaching session: who, which lecture, when. */
export interface Session {
  sessionId: string;
  userId: string;
  lectureId: string;
  createdAt: string;
}

/** The storage interface every database implements, so Postgres and memory are interchangeable. */
export interface Db {
  saveStudyPack(pack: StudyPack): Promise<void>;
  getStudyPack(lectureId: string): Promise<StudyPack | null>;
  createSession(userId: string, lectureId: string): Promise<Session>;
  logTeachEvent(event: TeachEvent): Promise<void>;
  getGapReport(sessionId: string): Promise<GapReport | null>;
  // Added for /api/turn: the decide step needs earlier turns' events (turn count, mistakes planted).
  getSession(sessionId: string): Promise<Session | null>;
  getSessionEvents(sessionId: string): Promise<TeachEvent[]>;
}

/** Move on after this many turns on one idea, so a student never gets stuck on it. */
export const MAX_TURNS_PER_CONCEPT = 4;
/** At most one planted mistake per idea. */
export const MAX_MISTAKES_PER_CONCEPT = 1;

/** Red below 0.4, yellow below 0.75, green from there. */
export function masteryStatus(mastery: number): MasteryStatus {
  if (mastery < 0.4) return "red";
  if (mastery < 0.75) return "yellow";
  return "green";
}

/** Seconds as m:ss for timestamps. */
export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** The onboarding profile used for hints. */
export interface UserProfile {
  name: string;
  interests: string[];
  style: "short" | "step-by-step" | "examples";
}
/** One step of a turn and how long it took. */
export interface AgentTrace {
  step: string;
  elapsedMs: number;
}
/** What the server is doing during a turn, for the live status line. */
export interface TeachingStatus {
  stage: "grading" | "thinking" | "speaking";
}
