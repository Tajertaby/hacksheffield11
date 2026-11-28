// getDb(): the "demo never dies" fallback from Postgres to the in-memory db.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { getDb, getGuestDb } from ".";
import { MemoryDb } from "./memory";

const pg = vi.hoisted(() => ({ db: {} as Record<string, ReturnType<typeof vi.fn>> }));
vi.mock("./postgres", () => ({ PostgresDb: { fromUrl: () => pg.db } }));

const METHODS = [
  "saveStudyPack",
  "getStudyPack",
  "createSession",
  "getSession",
  "logTeachEvent",
  "getSessionEvents",
  "getGapReport",
] as const;

function fakePostgres(impl: (method: string) => () => Promise<unknown>) {
  pg.db = Object.fromEntries(METHODS.map((m) => [m, vi.fn(impl(m))]));
}

const freshDb = (): Db => {
  delete (globalThis as { __cluelessDb?: Db }).__cluelessDb;
  return getDb();
};

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.DATABASE_URL = "postgres://fake";
});
afterAll(() => {
  delete process.env.DATABASE_URL;
  delete (globalThis as { __cluelessDb?: Db }).__cluelessDb;
});

describe("getDb", () => {
  it("uses the in-memory db, with the demo pack, when DATABASE_URL is unset", async () => {
    delete process.env.DATABASE_URL;
    const db = freshDb();
    expect(db).toBeInstanceOf(MemoryDb);
    expect(await db.getStudyPack(demoPack.lectureId)).toEqual(demoPack);
  });

  it("keeps one instance across calls (hot reloads)", () => {
    fakePostgres(() => async () => null);
    expect(freshDb()).toBe(getDb());
  });

  it("refreshes a legacy adapter before the guest progress page uses it", async () => {
    delete process.env.DATABASE_URL;
    const cache = globalThis as { __cluelessDb?: unknown };
    cache.__cluelessDb = { getStudyPack: vi.fn() };
    expect(await getGuestDb().listPractisedLectures("new-guest")).toEqual([]);
    expect(cache.__cluelessDb).toBeInstanceOf(MemoryDb);
  });

  it("runs a whole session in memory when Postgres is down", async () => {
    fakePostgres(() => async () => {
      throw new Error("ECONNREFUSED");
    });
    const db = freshDb();

    const s = await db.createSession("u1", demoPack.lectureId);
    await db.logTeachEvent({
      time: new Date().toISOString(),
      sessionId: s.sessionId,
      userId: "u1",
      lectureId: demoPack.lectureId,
      conceptId: "hashing",
      eventType: "explained",
      score: 0.8,
    });
    expect(await db.getStudyPack(demoPack.lectureId)).toEqual(demoPack);
    expect(await db.getSessionEvents(s.sessionId)).toHaveLength(1);
    expect((await db.getGapReport(s.sessionId))?.concepts[0].mastery).toBe(0.8);
    expect(pg.db.createSession).toHaveBeenCalled();
  });

  it("prefers Postgres when it answers", async () => {
    const stored = { ...demoPack, title: "From Postgres" };
    fakePostgres((m) => async () => (m === "getStudyPack" ? stored : null));
    expect(await freshDb().getStudyPack(demoPack.lectureId)).toBe(stored);
  });

  it("falls through to memory when Postgres has no row (e.g. the demo pack wasn't seeded)", async () => {
    fakePostgres(() => async () => null);
    const db = freshDb();
    expect(await db.getStudyPack(demoPack.lectureId)).toEqual(demoPack);
    expect(await db.getStudyPack("nope")).toBeNull();
    expect(await db.getSession("nope")).toBeNull();
  });
});
