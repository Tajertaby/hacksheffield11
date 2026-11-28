// Always contains the demo pack so the demo works with zero setup.
import type { Db, GapReport, Session, StudyPack, TeachEvent } from "@/shared/contract";
import { buildGapReport } from "@/shared/engine";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { bucketDaily, PROGRESS_DAYS, type ProgressReader } from "./progress";

export class MemoryDb implements Db, ProgressReader {
  private packs = new Map<string, StudyPack>([[demoPack.lectureId, demoPack]]);
  private sessions = new Map<string, Session>();
  private events: TeachEvent[] = [];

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
  async getGapReport(sessionId: string): Promise<GapReport | null> {
    const s = this.sessions.get(sessionId);
    const pack = s && this.packs.get(s.lectureId);
    return pack ? buildGapReport(pack, sessionId, await this.getSessionEvents(sessionId)) : null;
  }
}
