// Ingest workflow with the Gemini agents mocked: checks the clean-up that turns model output
// into a valid StudyPack (the real workflow runs, only the LLM calls are fake).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ingestLecture } from ".";

const generate = vi.hoisted(() => vi.fn());
vi.mock("@mastra/core/agent", () => ({
  Agent: class {
    id: string;
    constructor(cfg: { id: string }) {
      this.id = cfg.id;
    }
    generate(...args: unknown[]) {
      return generate(this.id, ...args);
    }
  },
}));

const transcript = [
  { start: 0, end: 60, text: "Intro" },
  { start: 60, end: 299.2, text: "Hashing" },
];

const concept = (over: object) => ({
  id: "hashing",
  name: "Hashing",
  summary: "s",
  keyFacts: ["a"],
  misconceptions: ["m"],
  naiveQuestions: ["q"],
  tStart: 0,
  tEnd: 60,
  ...over,
});

const conceptsReply = (concepts: object[]) => (id: string) => {
  if (id !== "ingest-concepts") throw new Error(`unexpected agent ${id}`);
  return { object: { concepts } };
};

beforeEach(() => {
  generate.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {}); // Mastra logs failing steps
});

describe("ingestLecture", () => {
  it("uses a provided transcript without transcribing", async () => {
    generate.mockImplementation(conceptsReply([concept({})]));
    const pack = await ingestLecture({ title: "Hash Maps 101!", transcript });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(pack.transcript).toEqual(transcript);
    expect(pack.durationSec).toBe(300);
    expect(pack.lectureId).toMatch(/^hash-maps-101-[0-9a-f]{6}$/);
    expect(pack.title).toBe("Hash Maps 101!");
  });

  it("cleans up concepts: unique slug ids, clamped timestamps, capped lists", async () => {
    generate.mockImplementation(
      conceptsReply([
        concept({ id: "Hash Functions!", tStart: -5, tEnd: 9999 }),
        concept({ id: "hash-functions", tStart: 100, tEnd: 0 }),
        concept({ id: "", name: "Load Factor", tStart: 200, tEnd: 150 }),
        concept({
          id: "caps",
          keyFacts: ["1", "", "2", "3", "4", "5", "6"],
          misconceptions: ["a", "b", "c"],
          naiveQuestions: ["", "q1", "q2", "q3", "q4"],
        }),
      ]),
    );
    const pack = await ingestLecture({ title: "L", transcript });
    const [a, b, c, d] = pack.concepts;

    expect(pack.concepts.map((x) => x.id)).toEqual(["hash-functions", "hash-functions-1", "load-factor", "caps"]);
    expect([a.tStart, a.tEnd]).toEqual([0, 300]); // clamped into the recording
    expect([b.tStart, b.tEnd]).toEqual([100, 300]); // missing end → end of recording
    expect([c.tStart, c.tEnd]).toEqual([200, 200]); // end never before start
    expect(d.keyFacts).toEqual(["1", "2", "3", "4", "5"]);
    expect(d.misconceptions).toEqual(["a", "b"]);
    expect(d.naiveQuestions).toEqual(["q1", "q2", "q3"]);
  });

  it("transcribes audio when there's no transcript, dropping empty segments", async () => {
    generate.mockImplementation((id: string) =>
      id === "ingest-transcriber"
        ? {
            object: {
              segments: [
                { start: 0, end: 30, text: "Hello" },
                { start: 30, end: 31, text: "  " },
              ],
            },
          }
        : { object: { concepts: [concept({})] } },
    );
    const pack = await ingestLecture({ title: "L", audio: { base64: "AAAA", mediaType: "audio/mpeg" } });
    expect(pack.transcript).toEqual([{ start: 0, end: 30, text: "Hello" }]);
    expect(generate.mock.calls.map((c) => c[0])).toEqual(["ingest-transcriber", "ingest-concepts"]);
  });

  it("extracts from PDF slides alone without generating a transcript or recording times", async () => {
    generate.mockImplementation(conceptsReply([concept({})]));
    const slides = { base64: "JVBERg==", mediaType: "application/pdf" };
    const pack = await ingestLecture({ title: "Slides", slides });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0][1][0].content).toContainEqual({
      type: "file",
      data: slides.base64,
      mediaType: slides.mediaType,
    });
    expect(pack.transcript).toEqual([]);
    expect(pack.durationSec).toBe(0);
    expect(pack.concepts[0]).toMatchObject({ name: "Hashing", tStart: 0, tEnd: 0 });
  });

  it("fails clearly without source material, or when no concepts come back", async () => {
    await expect(ingestLecture({ title: "L" })).rejects.toThrow(/Provide lecture slides, audio, or a transcript/);
    generate.mockImplementation(conceptsReply([]));
    await expect(ingestLecture({ title: "L", transcript })).rejects.toThrow(/No concepts/);
  });
});
