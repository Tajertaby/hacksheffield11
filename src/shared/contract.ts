export type ConceptId = string;

export interface ApiError {
  error: { code: string; message: string };
}

export interface TranscriptSegment {
  start: number; // seconds
  end: number; // seconds
  text: string;
}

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

export interface StudyPack {
  lectureId: string;
  title: string;
  durationSec: number;
  transcript: TranscriptSegment[];
  concepts: Concept[];
  createdAt: string; // ISO timestamp
}

export interface ChatMessage {
  role: "student" | "clueless";
  text: string;
}

export type CoreTurnMove = "naive_question" | "planted_mistake" | "understood" | "session_complete";

export type TurnMove = CoreTurnMove | "edge_case" | "analogy_hint" | "paused_for_ta";

export type FactStatus = "covered" | "missing" | "wrong";

export interface TurnGrade {
  confidence?: number | null;
  factStatuses: { fact: string; status: FactStatus }[];
  score: number; // 0..1
  caughtMistake: boolean | null; // null when no mistake was pending
}

export interface TurnRequest {
  sessionId: string;
  userId: string;
  lectureId: string;
  conceptId: ConceptId;
  studentText: string;
  history: ChatMessage[];
  pendingMistake: string | null;
}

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

export type ScreenReason = "self_harm" | "unsafe" | "manipulation" | "answer_request" | "off_topic";

export type TeachEventType = "explained" | "missed_fact" | "caught_mistake" | "fell_for_mistake" | "understood";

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

export type MasteryStatus = "red" | "yellow" | "green";

export interface ConceptReport {
  conceptId: ConceptId;
  name: string;
  mastery: number; // 0..1
  status: MasteryStatus;
  gaps: string[];
  rewatch: { tStart: number; tEnd: number };
}

export interface GapReport {
  sessionId: string;
  lectureId: string;
  mistakesPlanted: number;
  mistakesCaught: number;
  concepts: ConceptReport[];
}

export interface Session {
  sessionId: string;
  userId: string;
  lectureId: string;
  createdAt: string;
}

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

export const MAX_TURNS_PER_CONCEPT = 4;
export const MAX_MISTAKES_PER_CONCEPT = 1;

export function masteryStatus(mastery: number): MasteryStatus {
  if (mastery < 0.4) return "red";
  if (mastery < 0.75) return "yellow";
  return "green";
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export interface UserProfile {
  name: string;
  interests: string[];
  style: "short" | "step-by-step" | "examples";
}
export interface AgentTrace {
  step: string;
  elapsedMs: number;
}
export interface TeachingStatus {
  stage: "grading" | "thinking" | "speaking";
}
