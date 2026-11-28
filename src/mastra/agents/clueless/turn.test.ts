import { beforeAll, describe, expect, it } from "vitest";
import { MemoryDb } from "@/lib/db/memory";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { clampReply, runTurn } from "./turn";

beforeAll(() => {
  // Force the heuristic path: no network in unit tests.
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_KEY;
});

describe("clampReply", () => {
  it("keeps at most 2 sentences and strips markdown", () => {
    expect(clampReply("**Oh!** I see.  So what's next? And another thing.")).toBe("Oh! I see.");
    expect(clampReply("No punctuation here")).toBe("No punctuation here");
  });
});

describe("runTurn (heuristic fallback, in-memory db)", () => {
  it("plants on concept 1, detects the catch, logs events and builds a report", async () => {
    const db = new MemoryDb();
    const s = await db.createSession("u1", demoPack.lectureId);
    const base = { sessionId: s.sessionId, userId: "u1", lectureId: demoPack.lectureId, conceptId: "hashing" };

    const t1 = await runTurn(
      { ...base, studentText: "A hash function turns a key into an integer.", history: [], pendingMistake: null },
      db,
    );
    expect(t1.move).toBe("planted_mistake");
    expect(t1.plantedMistake).toBe(demoPack.concepts[0].misconceptions[0]);

    const t2 = await runTurn(
      {
        ...base,
        studentText:
          "No, that's wrong. It's deterministic, the index is the hash modulo the number of buckets, and lookup insert and delete are O(1) on average.",
        history: [{ role: "student", text: "A hash function turns a key into an integer." }],
        pendingMistake: t1.plantedMistake,
      },
      db,
    );
    expect(t2.grade.caughtMistake).toBe(true);
    expect(t2.move).toBe("understood");
    expect(t2.nextConceptId).toBe("collisions");

    const report = await db.getGapReport(s.sessionId);
    expect(report?.mistakesPlanted).toBe(1);
    expect(report?.mistakesCaught).toBe(1);
    expect(report?.concepts[0].status).toBe("green");
  });

  async function session() {
    const db = new MemoryDb();
    const s = await db.createSession("u1", demoPack.lectureId);
    const turn = (conceptId: string, studentText: string, pendingMistake: string | null = null) =>
      runTurn(
        {
          sessionId: s.sessionId,
          userId: "u1",
          lectureId: demoPack.lectureId,
          conceptId,
          studentText,
          history: [],
          pendingMistake,
        },
        db,
      );
    return { db, sessionId: s.sessionId, turn };
  }

  it("moves on after 4 turns even when the student is stuck, and reports every fact as a gap", async () => {
    const { db, sessionId, turn } = await session();
    const moves = [];
    for (let i = 0; i < 4; i++) moves.push(await turn("collisions", "um, I'm not sure"));
    expect(moves.map((m) => m.move)).toEqual(["naive_question", "naive_question", "naive_question", "understood"]);
    expect(moves[3].nextConceptId).toBe("resizing");
    expect(moves.slice(0, 3).every((m) => m.nextConceptId === null)).toBe(true);

    const c = (await db.getGapReport(sessionId))!.concepts[1];
    expect(c.status).toBe("red");
    expect(c.gaps).toEqual(demoPack.concepts[1].keyFacts);
  });

  it("plants at most once per concept", async () => {
    const { turn } = await session();
    const t1 = await turn("hashing", "um");
    expect(t1.move).toBe("planted_mistake");
    const t2 = await turn("hashing", "yeah", t1.plantedMistake);
    const t3 = await turn("hashing", "um");
    expect([t2.move, t3.move]).toEqual(["naive_question", "naive_question"]);
    expect(t3.plantedMistake).toBeNull();
  });

  it("completes the session on the last concept", async () => {
    const { turn } = await session();
    let last;
    for (let i = 0; i < 4; i++) last = await turn("resizing", "um");
    expect(last!.move).toBe("session_complete");
    expect(last!.nextConceptId).toBeNull();
  });

  it("rejects empty explanations and unknown concepts with a 400", async () => {
    const { turn } = await session();
    await expect(turn("hashing", "   ")).rejects.toMatchObject({ status: 400 });
    await expect(turn("nope", "hi")).rejects.toMatchObject({ status: 400 });
  });

  it("rejects unknown lectures", async () => {
    await expect(
      runTurn(
        {
          sessionId: "x",
          userId: "u",
          lectureId: "nope",
          conceptId: "c",
          studentText: "hi",
          history: [],
          pendingMistake: null,
        },
        new MemoryDb(),
      ),
    ).rejects.toThrow(/Unknown lecture/);
  });
});
