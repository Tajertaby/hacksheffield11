// Guests (no account) don't get their teaching sessions saved: their sessions and events live in
// this process's memory only, are never written to Postgres, and expire after GUEST_TTL_MS.
// Lectures are shared content, so study packs still come from the main db.
import type { GapReport, Session, StudyPack, TeachEvent } from "@/shared/contract";
import { buildGapReport } from "@/shared/engine";
import type { AppDb } from ".";
import { bucketDaily, PROGRESS_DAYS } from "./progress";

export const GUEST_TTL_MS = 6 * 60 * 60 * 1000;

export class GuestDb implements AppDb {
  private sessions = new Map<string, Session>();
  private events = new Map<string, TeachEvent[]>();

  constructor(
    private mainDb: () => AppDb,
    private now: () => number = Date.now,
  ) {}

  saveStudyPack = (pack: StudyPack) => this.mainDb().saveStudyPack(pack);
  getStudyPack = (lectureId: string) => this.mainDb().getStudyPack(lectureId);

  async createSession(userId: string, lectureId: string): Promise<Session> {
    this.prune();
    const s: Session = {
      sessionId: crypto.randomUUID(),
      userId,
      lectureId,
      createdAt: new Date(this.now()).toISOString(),
    };
    this.sessions.set(s.sessionId, s);
    this.events.set(s.sessionId, []);
    return s;
  }

  async logTeachEvent(event: TeachEvent) {
    // Only sessions created here: a guest can't write events into someone else's saved session.
    this.events.get(event.sessionId)?.push(event);
  }

  // Reads fall back to the main db for sessions saved before guests went memory-only (and the
  // seeded demo history). Guest writes never reach it, so nothing a guest says is read back from there.
  async getSession(sessionId: string) {
    return this.sessions.get(sessionId) ?? this.mainDb().getSession(sessionId);
  }

  async getSessionEvents(sessionId: string) {
    return this.sessions.has(sessionId)
      ? [...(this.events.get(sessionId) ?? [])]
      : this.mainDb().getSessionEvents(sessionId);
  }

  async getGapReport(sessionId: string): Promise<GapReport | null> {
    const s = this.sessions.get(sessionId);
    if (!s) return this.mainDb().getGapReport(sessionId);
    const pack = await this.mainDb().getStudyPack(s.lectureId);
    return pack ? buildGapReport(pack, sessionId, this.events.get(sessionId) ?? []) : null;
  }

  async getDailyMastery(userId: string, lectureId: string) {
    const since = new Date(this.now() - PROGRESS_DAYS * 86_400_000).toISOString();
    const mine = [...this.sessions.values()]
      .filter((s) => s.userId === userId && s.lectureId === lectureId)
      .flatMap((s) => this.events.get(s.sessionId) ?? [])
      .filter((e) => e.time >= since);
    return mine.length ? bucketDaily(mine) : this.mainDb().getDailyMastery(userId, lectureId);
  }

  private prune() {
    const cutoff = this.now() - GUEST_TTL_MS;
    for (const [id, s] of this.sessions) {
      if (Date.parse(s.createdAt) < cutoff) {
        this.sessions.delete(id);
        this.events.delete(id);
      }
    }
  }
}
