import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { noEvidence } from "@/shared/tutor";
import { POST } from "./route";

const { generateText, getStudyPack } = vi.hoisted(() => ({ generateText: vi.fn(), getStudyPack: vi.fn() }));
vi.mock("ai", async (original) => ({ ...(await original<typeof import("ai")>()), generateText }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ getStudyPack }) }));

function ask(conceptId = "hashing") {
  return POST(
    new Request("http://test/api/tutor", {
      method: "POST",
      body: JSON.stringify({
        lectureId: "uploaded-123",
        conceptId,
        evidence: noEvidence,
        history: [
          { role: "tutor", text: "How does it work?" },
          { role: "student", text: "I think keys are sorted." },
        ],
      }),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test");
  getStudyPack.mockResolvedValue({ ...demoPack, title: "My uploaded lecture", lectureId: "uploaded-123" });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

it("grounds the turn in the uploaded topic, its transcript interval and the student's words", async () => {
  const output = { evidence: noEvidence, reply: "Which bucket would hash 10 use with three buckets?" };
  generateText.mockResolvedValue({ output });
  expect(await (await ask()).json()).toEqual(output);
  expect(getStudyPack).toHaveBeenCalledWith("uploaded-123");
  const prompt = JSON.parse(generateText.mock.calls[0][0].prompt);
  expect(prompt.lecture).toBe("My uploaded lecture");
  expect(prompt.concept).toEqual(demoPack.concepts[0]);
  expect(prompt.excerpts).toEqual(demoPack.transcript.slice(1, 4).map((t) => t.text));
  expect(prompt.dialogue.at(-1).text).toBe("I think keys are sorted.");
});

it("rejects an unknown topic before calling the model", async () => {
  expect((await ask("missing-topic")).status).toBe(404);
  expect(generateText).not.toHaveBeenCalled();
});

it("returns a recoverable error on model failure", async () => {
  generateText.mockRejectedValue(new Error("model unavailable"));
  expect((await ask()).status).toBe(503);
});
