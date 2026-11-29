// getDb(): Postgres when DATABASE_URL is set, else in-memory. If Postgres errors at runtime,
// each call falls back to the in-memory db so the demo never dies (writes made during an
// outage live only in memory).
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";
import type { Db } from "@/shared/contract";
import { GuestDb } from "./guest";
import { MemoryDb } from "./memory";
import { PostgresDb } from "./postgres";
import type { ProgressReader } from "./progress";

/** The shared Db contract plus progress reads, which only the server needs. */
export type AppDb = Db & ProgressReader;

class ResilientDb implements AppDb {
  constructor(
    private primary: AppDb,
    private fallback: AppDb,
  ) {}

  private async run<K extends keyof AppDb>(
    method: K,
    ...args: Parameters<AppDb[K]>
  ): Promise<Awaited<ReturnType<AppDb[K]>>> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await (this.primary[method] as any)(...args);
    } catch (err) {
      console.error(`[db] postgres ${String(method)} failed, using in-memory fallback:`, (err as Error).message);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (this.fallback[method] as any)(...args);
    }
  }

  saveStudyPack = (...a: Parameters<Db["saveStudyPack"]>) => this.run("saveStudyPack", ...a);
  createSession = (...a: Parameters<Db["createSession"]>) => this.run("createSession", ...a);
  logTeachEvent = (...a: Parameters<Db["logTeachEvent"]>) => this.run("logTeachEvent", ...a);
  getSessionEvents = (...a: Parameters<Db["getSessionEvents"]>) => this.run("getSessionEvents", ...a);
  getDailyMastery = (...a: Parameters<AppDb["getDailyMastery"]>) => this.run("getDailyMastery", ...a);
  listPractisedLectures = (...a: Parameters<AppDb["listPractisedLectures"]>) => this.run("listPractisedLectures", ...a);
  exportUserData = (...a: Parameters<AppDb["exportUserData"]>) => this.run("exportUserData", ...a);
  // Deleting never falls back: if Postgres fails, the caller must hear about it rather than
  // be told data was deleted when it wasn't. Clears the in-memory copy too.
  // Like deleteUserData: never pretend a delete happened if Postgres failed.
  deleteUserLecture = async (userId: string, lectureId: string) => {
    const deleted = await this.primary.deleteUserLecture(userId, lectureId);
    await this.fallback.deleteUserLecture(userId, lectureId);
    return deleted;
  };
  deleteUserData = async (userId: string) => {
    const deleted = await this.primary.deleteUserData(userId);
    await this.fallback.deleteUserData(userId);
    return deleted;
  };
  // Existing historical reports remain readable, but the retired pack cannot start new practice.
  getStudyPack = async (id: string) =>
    id === DEMO_LECTURE_ID ? null : ((await this.run("getStudyPack", id)) ?? this.fallback.getStudyPack(id));
  getSession = async (id: string) => (await this.run("getSession", id)) ?? this.fallback.getSession(id);
  getGapReport = async (id: string) => (await this.run("getGapReport", id)) ?? this.fallback.getGapReport(id);
}

// Keep one instance across hot reloads in dev.
const g = globalThis as unknown as { __cluelessDb?: AppDb; __cluelessGuestDb?: AppDb };

/** Where sessions without an account go: memory only, never saved (see guest.ts). */
export function getGuestDb(): AppDb {
  // Older guest adapters may still hold a reference to a previous module’s getDb.
  if (g.__cluelessDb && typeof g.__cluelessDb.listPractisedLectures !== "function") getDb();
  if (typeof g.__cluelessGuestDb?.deleteUserLecture !== "function") g.__cluelessGuestDb = new GuestDb(getDb);
  return g.__cluelessGuestDb;
}

/** Choose the available lecture store for this server process. */
/**
 * The app's database: Postgres when DATABASE_URL is set (falling back to memory if it fails),
 * otherwise memory. The demo must never die.
 */
export function getDb(): AppDb {
  if (
    typeof g.__cluelessDb?.deleteUserLecture !== "function" ||
    typeof g.__cluelessDb.listPractisedLectures !== "function"
  ) {
    const memory = new MemoryDb();
    const url = process.env.DATABASE_URL;
    g.__cluelessDb = url ? new ResilientDb(PostgresDb.fromUrl(url), memory) : memory;
    console.log(`[db] using ${url ? "Postgres (Tiger Data) with in-memory fallback" : "in-memory db"}`);
  }
  return g.__cluelessDb;
}
