import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import type { StudyPack } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { POST } from "./route";
import { MAX_UPLOAD_MB } from "@/lib/upload-limits";

const ingestLecture = vi.hoisted(() => vi.fn());
vi.mock("@/mastra/workflows/ingest", () => ({ ingestLecture }));

const pack: StudyPack = { ...demoPack, lectureId: "uploaded-abc123", title: "Uploaded" };

function upload(fields: Record<string, string | File>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return POST(new Request("http://test/api/lectures", { method: "POST", body: form }));
}

const audio = (bytes = 10, name = "lecture.mp3", type = "") => new File([new Uint8Array(bytes)], name, { type });

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.DATABASE_URL;
  delete (globalThis as { __cluelessDb?: unknown }).__cluelessDb;
  ingestLecture.mockReset().mockResolvedValue(pack);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => {
  delete process.env.GEMINI_API_KEY;
});

describe("POST /api/lectures", () => {
  it("503s without a Gemini key", async () => {
    delete process.env.GEMINI_API_KEY;
    expect((await upload({ audio: audio() })).status).toBe(503);
  });

  it("400s on non-multipart bodies, missing audio, and bad transcript JSON", async () => {
    const json = await POST(new Request("http://test/api/lectures", { method: "POST", body: "{}" }));
    expect(json.status).toBe(400);
    expect((await upload({ title: "x" })).status).toBe(400);
    expect((await upload({ transcript: "not json" })).status).toBe(400);
    expect(ingestLecture).not.toHaveBeenCalled();
  });

  it("413s on recordings over the upload limit", async () => {
    expect((await upload({ audio: audio(MAX_UPLOAD_MB * 1024 * 1024 + 1) })).status).toBe(413);
  });

  it("ingests, saves the pack, and guesses the audio type from the extension", async () => {
    const res = await upload({ title: "  ", audio: audio(10, "talk.m4a") });
    expect(res.status).toBe(200);
    expect((await res.json()).lectureId).toBe(pack.lectureId);

    const input = ingestLecture.mock.calls[0][0];
    expect(input.title).toBe("Untitled lecture");
    expect(input.audio.mediaType).toBe("audio/mp4");
    expect(await getDb().getStudyPack(pack.lectureId)).toEqual(pack);
  });

  it("passes PDF slides to ingest (even untyped ones) and rejects unsupported PowerPoint files", async () => {
    await upload({ audio: audio(), slides: new File(["%PDF"], "s.pdf", { type: "application/pdf" }) });
    expect(ingestLecture.mock.calls[0][0].slides.mediaType).toBe("application/pdf");

    expect((await upload({ slides: new File(["%PDF"], "s.pdf") })).status).toBe(200);
    expect(ingestLecture.mock.calls[1][0].audio).toBeUndefined();
    expect(ingestLecture.mock.calls[1][0].slides.mediaType).toBe("application/pdf");

    expect((await upload({ audio: audio(), slides: new File(["pk"], "s.pptx") })).status).toBe(400);
    expect(ingestLecture).toHaveBeenCalledTimes(2);
  });

  it("keeps a real browser-provided type", async () => {
    await upload({ audio: audio(10, "rec.bin", "audio/webm") });
    expect(ingestLecture.mock.calls[0][0].audio.mediaType).toBe("audio/webm");
  });

  it("rejects valid JSON that is not a timestamped transcript", async () => {
    for (const transcript of ['"hello"', '[{"start":4,"end":1,"text":"hi"}]', '[{"text":2}]']) {
      expect((await upload({ transcript })).status).toBe(400);
    }
    expect(ingestLecture).not.toHaveBeenCalled();
  });

  it("accepts a transcript instead of audio", async () => {
    const transcript = [{ start: 0, end: 10, text: "hi" }];
    await upload({ transcript: JSON.stringify(transcript) });
    expect(ingestLecture.mock.calls[0][0].transcript).toEqual(transcript);
  });

  it("500s with the reason when ingest fails", async () => {
    ingestLecture.mockRejectedValue(new Error("Ingest failed: Transcription came back empty"));
    const res = await upload({ audio: audio() });
    expect(res.status).toBe(500);
    expect((await res.json()).error.message).toContain("Transcription came back empty");
  });
});
