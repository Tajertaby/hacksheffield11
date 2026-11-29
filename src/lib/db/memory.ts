// In-memory backing for guest and offline-service practice.
import type { Db, GapReport, Session, StudyPack, TeachEvent } from "@/shared/contract";
import { buildGapReport } from "@/shared/engine";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { bucketDaily, PROGRESS_DAYS, type ProgressReader } from "./progress";

/** Keep study packs and practice events available without Postgres. */
/**
 * An in-memory database with the same interface as Postgres. Used with no DATABASE_URL, as the
 * fallback when Postgres fails, and in tests.
 */
export class MemoryDb implements Db, ProgressReader {
  private packs = new Map<string, StudyPack>();
  private sessions = new Map<string, Session>();
  private events: TeachEvent[] = [];

  constructor() {
    if (process.env.NODE_ENV === "test") this.packs.set(demoPack.lectureId, demoPack);
    else if (process.env.CLUELESS_SMOKE_FIXTURE === "1") {
      const pack = { ...demoPack, lectureId: "ci-practice" };
      this.packs.set(pack.lectureId, pack);
    }
  }

  async saveStudyPack(pack: StudyPack) {
    this.packs.set(pack.lectureId, pack);
  }
  async getStudyPack(lectureId: string) {
    return this.packs.get(lectureId) ?? null;
  }
  async createSession(userId: string, lectureId: string) {
    const s: Session = { sessionId: crypto.randomUUID(), userId, lectureId, createdAt: new Date().toISOString() };
    this.sessions.set(s.sessionId, s);
    return s;
  }
  async getSession(sessionId: string) {
    return this.sessions.get(sessionId) ?? null;
  }
  async logTeachEvent(event: TeachEvent) {
    this.events.push(event);
  }
  async getSessionEvents(sessionId: string) {
    return this.events.filter((e) => e.sessionId === sessionId);
  }
  async getDailyMastery(userId: string, lectureId: string) {
    const since = new Date(Date.now() - PROGRESS_DAYS * 86_400_000).toISOString();
    return bucketDaily(this.events.filter((e) => e.userId === userId && e.lectureId === lectureId && e.time >= since));
  }
  async listPractisedLectures(userId: string) {
    const byLecture = new Map<string, { lectureId: string; sessions: number; lastPractised: string }>();
    for (const s of this.sessions.values()) {
      if (s.userId !== userId) continue;
      const row = byLecture.get(s.lectureId) ?? { lectureId: s.lectureId, sessions: 0, lastPractised: s.createdAt };
      row.sessions++;
      if (s.createdAt > row.lastPractised) row.lastPractised = s.createdAt;
      byLecture.set(s.lectureId, row);
    }
    return [...byLecture.values()].sort((a, b) => b.lastPractised.localeCompare(a.lastPractised));
  }
  async exportUserData(userId: string) {
    return {
      sessions: [...this.sessions.values()]
        .filter((s) => s.userId === userId)
        .map(({ sessionId, lectureId, createdAt }) => ({ sessionId, lectureId, createdAt })),
      events: this.events
        .filter((e) => e.userId === userId)
        .map(({ time, sessionId, lectureId, conceptId, eventType, score, detail }) => ({
          time,
          sessionId,
          lectureId,
          conceptId,
          eventType,
          score,
          detail,
        })),
    };
  }
  async deleteUserData(userId: string) {
    const before = this.events.length;
    this.events = this.events.filter((e) => e.userId !== userId);
    let sessions = 0;
    for (const [id, s] of this.sessions) if (s.userId === userId && this.sessions.delete(id)) sessions++;
    return { sessions, events: before - this.events.length };
  }
  async deleteUserLecture(userId: string, lectureId: string) {
    const before = this.events.length;
    this.events = this.events.filter((e) => !(e.userId === userId && e.lectureId === lectureId));
    let sessions = 0;
    for (const [id, s] of this.sessions) {
      if (s.userId === userId && s.lectureId === lectureId && this.sessions.delete(id)) sessions++;
    }
    return { sessions, events: before - this.events.length };
  }
  async getGapReport(sessionId: string): Promise<GapReport | null> {
    const s = this.sessions.get(sessionId);
    const pack = s && this.packs.get(s.lectureId);
    return pack ? buildGapReport(pack, sessionId, await this.getSessionEvents(sessionId)) : null;
  }
}
