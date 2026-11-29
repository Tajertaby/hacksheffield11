// SQL injection: attack strings must only ever reach Postgres as query parameters, never as SQL
// text, and the API rejects ids that don't look like ids before they get near the database.
import type { Pool } from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as lecturesGet } from "@/app/api/lectures/[id]/route";
import { GET as reportGet } from "@/app/api/report/route";
import { POST as sessionsPost } from "@/app/api/sessions/route";
import { POST as turnPost } from "@/app/api/turn/route";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { PostgresDb } from "./postgres";
import { isValidId } from "./validate";

const ATTACKS = [
  "'; DROP TABLE sessions; --",
  "x' OR '1'='1",
  "1; DELETE FROM teach_events",
  "demo-hash-maps' UNION SELECT pack FROM study_packs --",
  "$1",
  "\\'; SELECT pg_sleep(10); --",
];

describe("PostgresDb parameterizes every query", () => {
  it("never puts caller-supplied values into the SQL text", async () => {
    const query = vi.fn<(sql: string, params?: unknown[]) => Promise<{ rows: never[] }>>(async () => ({ rows: [] }));
    const db = new PostgresDb({ query } as unknown as Pool);

    for (const a of ATTACKS) {
      await db.getStudyPack(a);
      await db.getSession(a);
      await db.getSessionEvents(a);
      await db.getGapReport(a);
      await db.getDailyMastery(a, a);
      await db.createSession(a, a).catch(() => {}); // fake pool returns no row
      await db.saveStudyPack({ ...demoPack, lectureId: a, title: a });
      await db.logTeachEvent({
        time: new Date().toISOString(),
        sessionId: a,
        userId: a,
        lectureId: a,
        conceptId: a,
        eventType: "explained",
        score: 0,
        detail: a,
      });
    }

    expect(query.mock.calls.length).toBeGreaterThanOrEqual(ATTACKS.length * 8);
    for (const [sql, params] of query.mock.calls) {
      // "$1" is also the real placeholder, so it's checked via the params below instead.
      for (const a of ATTACKS.filter((x) => x !== "$1")) expect(sql).not.toContain(a);
      expect(sql).toMatch(/\$1/);
      expect(params?.some((p) => typeof p === "string" && ATTACKS.some((a) => p.includes(a)))).toBe(true);
    }
  });
});

describe("isValidId", () => {
  it("accepts the app's real ids", () => {
    for (const id of [
      crypto.randomUUID(),
      "demo-hash-maps",
      "demo-user",
      "hash-maps-3f2a1c",
      `local-${crypto.randomUUID()}`,
      "hashing",
    ]) {
      expect(isValidId(id)).toBe(true);
    }
  });
  it("rejects attacks, non-strings and oversized values", () => {
    for (const v of [...ATTACKS, "", "a".repeat(129), "with space", "café", 42, null, undefined, {}, ["x"]]) {
      expect(isValidId(v)).toBe(false);
    }
  });
});

describe("API routes reject attack ids with a 400", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.GEMINI_API_KEY;
    delete (globalThis as { __cluelessDb?: unknown }).__cluelessDb;
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  const json = (url: string, body: unknown) => new Request(url, { method: "POST", body: JSON.stringify(body) });
  const attack = ATTACKS[0];

  it("POST /api/sessions", async () => {
    expect(
      (await sessionsPost(json("http://t/api/sessions", { userId: attack, lectureId: demoPack.lectureId }))).status,
    ).toBe(400);
    expect((await sessionsPost(json("http://t/api/sessions", { userId: "u1", lectureId: { $ne: 1 } }))).status).toBe(
      400,
    );
  });

  it("POST /api/turn", async () => {
    const valid = {
      sessionId: "s1",
      userId: "u1",
      lectureId: demoPack.lectureId,
      conceptId: "hashing",
      studentText: "hi",
    };
    for (const field of ["sessionId", "userId", "lectureId", "conceptId"]) {
      const res = await turnPost(json("http://t/api/turn", { ...valid, [field]: attack }));
      expect(res.status).toBe(400);
      expect((await res.json()).error.message).toBe(`Invalid ${field}`);
    }
    expect((await turnPost(json("http://t/api/turn", { ...valid, studentText: { evil: true } }))).status).toBe(400);
    expect((await turnPost(json("http://t/api/turn", { ...valid, history: "x" }))).status).toBe(400);
    expect((await turnPost(json("http://t/api/turn", null))).status).toBe(400);
  });

  it("GET /api/report", async () => {
    expect((await reportGet(new Request(`http://t/api/report?sessionId=${encodeURIComponent(attack)}`))).status).toBe(
      400,
    );
  });

  it("GET /api/lectures/[id]", async () => {
    const res = await lecturesGet(new Request("http://t"), { params: Promise.resolve({ id: attack }) } as never);
    expect(res.status).toBe(400);
    const ok = await lecturesGet(new Request("http://t"), {
      params: Promise.resolve({ id: demoPack.lectureId }),
    } as never);
    expect(ok.status).toBe(200);
  });
});
