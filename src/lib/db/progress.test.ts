import type { Pool } from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/report/progress/route";
import type { TeachEvent } from "@/shared/contract";
import { FELL_FOR_MISTAKE_PENALTY } from "@/shared/engine";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { getDb } from ".";
import { MemoryDb } from "./memory";
import { PostgresDb } from "./postgres";
import { bucketDaily, buildProgress, type DailyConceptMastery } from "./progress";

const [c1, c2, c3] = demoPack.concepts.map((c) => c.id);

const ev = (time: string, conceptId: string, eventType: TeachEvent["eventType"], score = 0): TeachEvent => ({
  time,
  sessionId: "s1",
  userId: "u1",
  lectureId: demoPack.lectureId,
  conceptId,
  eventType,
  score,
});

const row = (day: string, conceptId: string, bestScore: number | null, mistakesMissed = 0): DailyConceptMastery => ({
  day: `${day}T00:00:00.000Z`,
  conceptId,
  bestScore,
  explanations: bestScore === null ? 0 : 1,
  mistakesCaught: 0,
  mistakesMissed,
});

describe("bucketDaily (in-memory daily_mastery)", () => {
  it("groups by UTC day and concept, with the same columns as the continuous aggregate", () => {
    const rows = bucketDaily([
      ev("2026-11-27T23:59:00.000Z", c1, "explained", 0.4),
      ev("2026-11-27T10:00:00.000Z", c1, "explained", 0.6),
      ev("2026-11-27T10:01:00.000Z", c1, "caught_mistake", 0.6),
      ev("2026-11-28T00:01:00.000Z", c1, "fell_for_mistake", 0.2),
      ev("2026-11-28T00:02:00.000Z", c2, "missed_fact", 0.2),
    ]);
    expect(rows).toEqual([
      {
        day: "2026-11-27T00:00:00.000Z",
        conceptId: c1,
        bestScore: 0.6,
        explanations: 2,
        mistakesCaught: 1,
        mistakesMissed: 0,
      },
      {
        day: "2026-11-28T00:00:00.000Z",
        conceptId: c1,
        bestScore: null,
        explanations: 0,
        mistakesCaught: 0,
        mistakesMissed: 1,
      },
      {
        day: "2026-11-28T00:00:00.000Z",
        conceptId: c2,
        bestScore: null,
        explanations: 0,
        mistakesCaught: 0,
        mistakesMissed: 0,
      },
    ]);
  });
});

describe("buildProgress", () => {
  it("carries each concept's latest score forward and counts untaught concepts as 0", () => {
    const p = buildProgress(demoPack, [
      row("2026-11-26", c1, 0.6),
      row("2026-11-27", c2, 0.9),
      row("2026-11-28", c1, 0.3),
      row("2026-11-28", c3, 0.6),
    ]);
    expect(p.days.map((d) => d.mastery)).toEqual([0.2, 0.5, 0.6]);
    expect(p.days[1].concepts.map((c) => c.mastery)).toEqual([0.6, 0.9, 0]);
    expect(p.days[2].concepts.map((c) => c.mastery)).toEqual([0.3, 0.9, 0.6]);
  });

  it("applies the gap report's penalty for falling for a planted mistake", () => {
    const p = buildProgress(demoPack, [row("2026-11-28", c1, 0.9, 1)]);
    expect(p.days[0].concepts[0].mastery).toBeCloseTo(0.9 - FELL_FOR_MISTAKE_PENALTY);
  });

  it("skips days with no explanations and concepts that aren't in the pack", () => {
    const p = buildProgress(demoPack, [row("2026-11-26", c1, null, 1), row("2026-11-27", "not-a-concept", 1)]);
    expect(p.days).toEqual([]);
  });
});

describe("getDailyMastery", () => {
  it("MemoryDb only reads this user's events for this lecture from the last 30 days", async () => {
    const db = new MemoryDb();
    const now = new Date().toISOString();
    await db.logTeachEvent(ev(now, c1, "explained", 0.7));
    await db.logTeachEvent({ ...ev(now, c1, "explained", 1), userId: "someone-else" });
    await db.logTeachEvent({ ...ev(now, c1, "explained", 1), lectureId: "other-lecture" });
    await db.logTeachEvent(ev(new Date(Date.now() - 40 * 86_400_000).toISOString(), c1, "explained", 1));
    const rows = await db.getDailyMastery("u1", demoPack.lectureId);
    expect(rows).toHaveLength(1);
    expect(rows[0].bestScore).toBe(0.7);
  });

  it("PostgresDb reads the continuous aggregate and turns bigint sums into numbers", async () => {
    const query = vi.fn(async () => ({
      rows: [
        {
          day: new Date("2026-11-28T00:00:00.000Z"),
          concept_id: c1,
          best_score: 0.5,
          explanations: "2",
          mistakes_caught: "1",
          mistakes_missed: "0",
        },
      ],
    }));
    const db = new PostgresDb({ query } as unknown as Pool);
    expect(await db.getDailyMastery("u1", demoPack.lectureId)).toEqual([
      {
        day: "2026-11-28T00:00:00.000Z",
        conceptId: c1,
        bestScore: 0.5,
        explanations: 2,
        mistakesCaught: 1,
        mistakesMissed: 0,
      },
    ]);
    expect(query).toHaveBeenCalledWith(expect.stringMatching(/FROM daily_mastery/), ["u1", demoPack.lectureId, 30]);
  });
});

describe("GET /api/report/progress", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete (globalThis as { __cluelessDb?: unknown }).__cluelessDb;
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  const get = (sessionId?: string) =>
    GET(new Request(`http://t/api/report/progress${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""}`));

  it("rejects missing, invalid and unknown session ids", async () => {
    expect((await get()).status).toBe(400);
    expect((await get("x' OR '1'='1")).status).toBe(400);
    expect((await get("no-such-session")).status).toBe(404);
  });

  it("returns the session's user's progress on that lecture", async () => {
    const db = getDb();
    const s = await db.createSession("u1", demoPack.lectureId);
    await db.logTeachEvent({ ...ev(new Date().toISOString(), c1, "explained", 0.9), sessionId: s.sessionId });
    const res = await get(s.sessionId);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.lectureId).toBe(demoPack.lectureId);
    expect(body.days).toHaveLength(1);
    expect(body.days[0].concepts[0]).toMatchObject({ conceptId: c1, mastery: 0.9 });
  });
});
