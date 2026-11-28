// PostgresDb row ↔ contract mapping, against a fake pg Pool (no database needed).
import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { PostgresDb } from "./postgres";

const T = new Date("2026-11-28T12:00:00.000Z");

/** A Pool whose query() answers by matching the SQL text. */
function fakePool(answers: [RegExp, unknown[]][]) {
  const query = vi.fn(async (...[sql]: [sql: string, params?: unknown[]]) => ({
    rows: answers.find(([re]) => re.test(sql))?.[1] ?? [],
  }));
  return { db: new PostgresDb({ query } as unknown as Pool), query };
}

const eventRow = (over: object) => ({
  time: T,
  session_id: "s1",
  user_id: "u1",
  lecture_id: demoPack.lectureId,
  concept_id: "hashing",
  event_type: "explained",
  score: 0.5,
  detail: null,
  ...over,
});

describe("PostgresDb", () => {
  it("maps event rows to TeachEvents: ISO times, and no detail key when it's null", async () => {
    const { db } = fakePool([
      [/FROM teach_events/, [eventRow({}), eventRow({ event_type: "missed_fact", detail: "a fact" })]],
    ]);
    const events = await db.getSessionEvents("s1");
    expect(events[0]).toEqual({
      time: T.toISOString(),
      sessionId: "s1",
      userId: "u1",
      lectureId: demoPack.lectureId,
      conceptId: "hashing",
      eventType: "explained",
      score: 0.5,
    });
    expect(events[1]).toMatchObject({ eventType: "missed_fact", detail: "a fact" });
  });

  it("writes events with columns in schema order and a null detail", async () => {
    const { db, query } = fakePool([]);
    const e = {
      time: T.toISOString(),
      sessionId: "s1",
      userId: "u1",
      lectureId: "l",
      conceptId: "c",
      eventType: "explained" as const,
      score: 1,
    };
    await db.logTeachEvent(e);
    expect(query.mock.calls[0][1]).toEqual([e.time, "s1", "u1", "l", "c", "explained", 1, null]);
  });

  it("builds a gap report from the session's pack and events", async () => {
    const { db } = fakePool([
      [/FROM sessions/, [{ session_id: "s1", user_id: "u1", lecture_id: demoPack.lectureId, created_at: T }]],
      [/FROM study_packs/, [{ pack: demoPack }]],
      [/FROM teach_events/, [eventRow({ score: 1 }), eventRow({ event_type: "understood", score: 1 })]],
    ]);
    const r = await db.getGapReport("s1");
    expect(r?.concepts[0]).toMatchObject({ conceptId: "hashing", mastery: 1, status: "green", gaps: [] });
  });

  it("returns null for unknown sessions and lectures", async () => {
    const { db } = fakePool([]);
    expect(await db.getGapReport("nope")).toBeNull();
    expect(await db.getStudyPack("nope")).toBeNull();
    expect(await db.getSession("nope")).toBeNull();
  });
});
