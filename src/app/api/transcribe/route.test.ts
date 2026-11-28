import { expect, it, vi } from "vitest";
import { POST } from "./route";

const generateText = vi.hoisted(() => vi.fn());
vi.mock("ai", () => ({ generateText }));
vi.mock("@/shared/gemini", () => ({ geminiIngestModel: "mock", hasGeminiKey: () => true }));

function request(type: string, body: Uint8Array<ArrayBuffer>) {
  return new Request("http://localhost/api/transcribe", { method: "POST", headers: { "content-type": type }, body });
}

it("transcribes a recorded answer and returns the editable text", async () => {
  generateText.mockResolvedValueOnce({ text: "  My answer. " });
  const res = await POST(request("audio/mp4; codecs=aac", new Uint8Array([1, 2])));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ text: "My answer." });
});

it("rejects unsupported formats, empty clips and oversized clips", async () => {
  expect((await POST(request("text/plain", new Uint8Array([1])))).status).toBe(415);
  expect((await POST(request("audio/webm", new Uint8Array()))).status).toBe(400);
  expect((await POST(request("audio/webm", new Uint8Array(4 * 1024 * 1024 + 1)))).status).toBe(413);
});

it("reports silence and upstream failures", async () => {
  generateText.mockResolvedValueOnce({ text: " " }).mockRejectedValueOnce(new Error("offline"));
  expect((await POST(request("audio/mp4", new Uint8Array([1])))).status).toBe(422);
  expect((await POST(request("audio/mp4", new Uint8Array([1])))).status).toBe(502);
});
