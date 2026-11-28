// runTurn's LLM path, with the Gemini agent mocked out (no network).
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryDb } from "@/lib/db/memory";
import type { TurnRequest } from "@/shared/contract";
import { plantLine } from "@/shared/engine";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { runTurn } from "./turn";

const generate = vi.hoisted(() => vi.fn());
vi.mock("./agent", () => ({ cluelessAgent: { generate } }));

const hashing = demoPack.concepts[0];
const collisions = demoPack.concepts[1];

/** What the structured LLM call returns: statuses by fact index (caughtMistake only when one is pending). */
const llm = (o: { statuses?: string[]; caughtMistake?: boolean; replies?: Record<string, string> }) => ({
  object: { statuses: o.statuses ?? [], caughtMistake: o.caughtMistake, replies: o.replies ?? {} },
});

async function setup() {
  const db = new MemoryDb();
  const s = await db.createSession("u1", demoPack.lectureId);
  const req = (over: Partial<TurnRequest>): TurnRequest => ({
    sessionId: s.sessionId,
    userId: "u1",
    lectureId: demoPack.lectureId,
    conceptId: hashing.id,
    studentText: "A hash function turns a key into an integer.",
    history: [],
    pendingMistake: null,
    ...over,
  });
  return { db, sessionId: s.sessionId, req };
}

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  generate.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => {
  delete process.env.GEMINI_API_KEY;
});

describe("runTurn with the LLM", () => {
  it("only asks for replies the decide step could pick this turn", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({ statuses: ["covered"], replies: { plantedMistake: "Oh, so they're sorted." } }));
    await runTurn(req({}), db);

    const prompt = generate.mock.calls[0][0] as string;
    // Concept 1, turn 1 always plants, whatever the score.
    expect(prompt).toContain("Write replies for: planted_mistake.");
    expect(prompt).toContain(`MISCONCEPTION TO PLANT if asked: "${hashing.misconceptions[0]}"`);
  });

  it("labels Clueless's own lines in the prompt so they aren't graded as the student's", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({}));
    await runTurn(
      req({
        conceptId: collisions.id,
        history: [
          { role: "student", text: "two keys land in one bucket" },
          { role: "clueless", text: "Does that mean you chain them?" },
        ],
      }),
      db,
    );
    const prompt = generate.mock.calls[0][0] as string;
    expect(prompt).toContain("Classmate: two keys land in one bucket");
    expect(prompt).toContain("You: Does that mean you chain them?");
  });

  it("grades against our own fact list, filling gaps the model left as missing", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({ statuses: ["covered", "covered"] }));
    const res = await runTurn(req({}), db);

    expect(res.grade.factStatuses.map((f) => f.fact)).toEqual(hashing.keyFacts);
    expect(res.grade.factStatuses.map((f) => f.status)).toEqual(["covered", "covered", "missing", "missing"]);
    expect(res.grade.score).toBe(0.5);
  });

  it("only asks about a catch when a mistake is pending, and treats a non-answer as falling for it", async () => {
    const schemaKeys = (call: number) => Object.keys(generate.mock.calls[call][1].structuredOutput.schema.shape);

    const a = await setup();
    generate.mockResolvedValue(llm({ caughtMistake: true }));
    expect((await runTurn(a.req({}), a.db)).grade.caughtMistake).toBeNull();
    expect(schemaKeys(0)).not.toContain("caughtMistake");

    const b = await setup();
    generate.mockResolvedValue(llm({}));
    const res = await runTurn(b.req({ pendingMistake: hashing.misconceptions[0] }), b.db);
    expect(schemaKeys(1)).toContain("caughtMistake");
    expect(res.grade.caughtMistake).toBe(false);
    const events = await b.db.getSessionEvents(b.sessionId);
    expect(events.map((e) => e.eventType)).toContain("fell_for_mistake");
  });

  it("speaks the LLM's reply for the chosen move, clamped to 2 sentences", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(
      llm({ replies: { plantedMistake: "Oh, so hash maps are **sorted**. That's why they're fast! Right? Cool." } }),
    );
    const res = await runTurn(req({}), db);
    expect(res.move).toBe("planted_mistake");
    expect(res.plantedMistake).toBe(hashing.misconceptions[0]);
    expect(res.reply).toBe("Oh, so hash maps are sorted. That's why they're fast!");
  });

  it("falls back to the template line when the model leaves that move's reply blank", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({ replies: { plantedMistake: "   " } }));
    expect((await runTurn(req({}), db)).reply).toBe(plantLine(hashing.misconceptions[0]));
  });

  it("falls back to heuristic grading when the LLM errors or returns nothing", async () => {
    for (const fail of [() => generate.mockRejectedValue(new Error("boom")), () => generate.mockResolvedValue({})]) {
      const { db, req } = await setup();
      fail();
      const res = await runTurn(req({}), db);
      expect(res.move).toBe("planted_mistake");
      expect(res.grade.factStatuses[0]).toEqual({ fact: hashing.keyFacts[0], status: "covered" });
      expect(res.reply).toBe(plantLine(hashing.misconceptions[0]));
    }
  });

  it("sends Gemini's safety filters on every turn", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({}));
    await runTurn(req({}), db);
    const { safetySettings } = generate.mock.calls[0][1].providerOptions.google;
    expect(safetySettings).toHaveLength(4);
    expect(safetySettings.every((s: { threshold: string }) => s.threshold === "BLOCK_MEDIUM_AND_ABOVE")).toBe(true);
  });

  it("replaces a generated reply that recites an unmentioned key fact", async () => {
    const { db, req } = await setup();
    generate.mockResolvedValue(llm({ replies: { plantedMistake: hashing.keyFacts[2] } }));
    expect((await runTurn(req({}), db)).reply).toBe(plantLine(hashing.misconceptions[0]));
  });

  it("regenerates a leaky question once and keeps the original grade", async () => {
    const { db, req } = await setup();
    generate
      .mockResolvedValueOnce(llm({ replies: { naiveQuestion: collisions.keyFacts[1] } }))
      .mockResolvedValueOnce({ object: { question: "Can you give me an example?" } });
    const result = await runTurn(req({ conceptId: collisions.id }), db);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.reply).toBe("Can you give me an example?");
    expect(result.grade.score).toBe(0);
  });

  it("never calls the LLM without an API key", async () => {
    delete process.env.GEMINI_API_KEY;
    const { db, req } = await setup();
    await runTurn(req({}), db);
    expect(generate).not.toHaveBeenCalled();
  });

  // Keep last: the cooldown is module state.
  it("skips the LLM for a minute after a rate-limit error, then tries again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { db, req } = await setup();
    generate.mockRejectedValue(new Error("429 RESOURCE_EXHAUSTED: quota exceeded"));
    await runTurn(req({}), db);
    expect(generate).toHaveBeenCalledTimes(1);

    await runTurn(req({ conceptId: collisions.id }), db);
    expect(generate).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(61_000);
    generate.mockResolvedValue(llm({}));
    await runTurn(req({ conceptId: collisions.id }), db);
    expect(generate).toHaveBeenCalledTimes(2);
  });
});
