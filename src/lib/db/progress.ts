// Progress over time: turns daily mastery rows into a per-day picture of how well a student knows
// each idea.

import type { StudyPack, TeachEvent } from "@/shared/contract";
import { FELL_FOR_MISTAKE_PENALTY } from "@/shared/engine";

/** How far back progress looks. */
export const PROGRESS_DAYS = 30;

/** One row of the daily_mastery continuous aggregate (db/schema.sql). */
export interface DailyConceptMastery {
  day: string;
  conceptId: string;
  bestScore: number | null;
  explanations: number;
  mistakesCaught: number;
  mistakesMissed: number;
}

/** One day: overall mastery and each idea's mastery. */
export interface ProgressDay {
  day: string;
  mastery: number;
  concepts: { conceptId: string; name: string; mastery: number }[];
}

/** A student's daily progress on one lecture. */
export interface Progress {
  lectureId: string;
  days: ProgressDay[];
}

/** A lecture someone has practised, newest first. */
export interface PractisedLecture {
  lectureId: string;
  sessions: number;
  lastPractised: string;
}

/** Everything stored about one learner's practice, for "export my data". */
export interface UserData {
  sessions: { sessionId: string; lectureId: string; createdAt: string }[];
  events: {
    time: string;
    sessionId: string;
    lectureId: string;
    conceptId: string;
    eventType: string;
    score: number;
    detail?: string | null;
  }[];
}

/** Reads and deletes a learner's practice. Postgres, memory and guest storage all implement it. */
export interface ProgressReader {
  getDailyMastery(userId: string, lectureId: string): Promise<DailyConceptMastery[]>;
  listPractisedLectures(userId: string): Promise<PractisedLecture[]>;
  exportUserData(userId: string): Promise<UserData>;
  /** Permanently removes the learner's sessions and teach events. Returns how many rows went. */
  deleteUserData(userId: string): Promise<{ sessions: number; events: number }>;
  /** Removes one lecture from a learner's history: their sessions and teach events for it. */
  deleteUserLecture(userId: string, lectureId: string): Promise<{ sessions: number; events: number }>;
}

/** The in-memory equivalent of daily_mastery: same columns, same UTC day buckets. */
export function bucketDaily(events: TeachEvent[]): DailyConceptMastery[] {
  const rows = new Map<string, DailyConceptMastery>();
  for (const e of events) {
    const day = `${e.time.slice(0, 10)}T00:00:00.000Z`;
    const key = `${day}|${e.conceptId}`;
    let row = rows.get(key);
    if (!row) {
      row = { day, conceptId: e.conceptId, bestScore: null, explanations: 0, mistakesCaught: 0, mistakesMissed: 0 };
      rows.set(key, row);
    }
    if (e.eventType === "explained") {
      row.explanations++;
      row.bestScore = Math.max(row.bestScore ?? 0, e.score);
    }
    if (e.eventType === "caught_mistake") row.mistakesCaught++;
    if (e.eventType === "fell_for_mistake") row.mistakesMissed++;
  }
  return [...rows.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Where the student stood at the end of each day they practised: each concept keeps its latest
 * score until they teach it again, and untaught concepts count as 0, like the gap report.
 */
export function buildProgress(pack: StudyPack, rows: DailyConceptMastery[]): Progress {
  const latest = new Map<string, number>();
  const days: ProgressDay[] = [];
  const byDay = Map.groupBy(rows, (r) => r.day);
  for (const day of [...byDay.keys()].sort()) {
    for (const r of byDay.get(day)!) {
      if (r.bestScore === null) continue;
      const penalty = r.mistakesMissed > 0 ? FELL_FOR_MISTAKE_PENALTY : 0;
      latest.set(r.conceptId, Math.max(0, r.bestScore - penalty));
    }
    const concepts = pack.concepts.map((c) => ({ conceptId: c.id, name: c.name, mastery: latest.get(c.id) ?? 0 }));
    if (!concepts.some((c) => latest.has(c.conceptId))) continue;
    const mastery = concepts.reduce((s, c) => s + c.mastery, 0) / (concepts.length || 1);
    days.push({ day, mastery: Math.round(mastery * 100) / 100, concepts });
  }
  return { lectureId: pack.lectureId, days };
}
