// Shared contract: the source of truth for every team member.
// Change only with team agreement.

export type ConceptId = string;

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

export type TurnMove =
  | "naive_question"
  | "planted_mistake"
  | "understood"
  | "session_complete";

export type FactStatus = "covered" | "missing" | "wrong";

export interface TurnGrade {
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
  reply: string;
  move: TurnMove;
  conceptId: ConceptId;
  nextConceptId: ConceptId | null;
  plantedMistake: string | null;
  grade: TurnGrade;
}

export type TeachEventType =
  | "explained"
  | "missed_fact"
  | "caught_mistake"
  | "fell_for_mistake"
  | "understood";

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

// Rules shared by agent, data and frontend.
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
