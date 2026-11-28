import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/tts/route";
import { DEFAULT_VOICE, getVoice, isVoiceKey, VOICES } from "./voices";

describe("voices", () => {
  it("has three distinct voices", () => {
    expect(VOICES).toHaveLength(3);
    expect(new Set(VOICES.map((v) => v.elevenLabsVoiceId)).size).toBe(3);
  });
  it("falls back to the default for unknown keys", () => {
    expect(getVoice("nope").key).toBe(DEFAULT_VOICE);
    expect(getVoice(undefined).key).toBe(DEFAULT_VOICE);
    expect(isVoiceKey("will")).toBe(true);
    expect(isVoiceKey("george")).toBe(false);
  });
});

describe("POST /api/tts voice handling", () => {
  const req = (body: unknown) => new Request("http://x/api/tts", { method: "POST", body: JSON.stringify(body) });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("rejects an unknown voice", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test");
    expect((await POST(req({ text: "hi", voice: "george" }))).status).toBe(400);
  });

  it("sends the chosen voice's ElevenLabs id", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test");
    const fetchMock = vi.fn(async () => new Response("mp3", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await POST(req({ text: "hi", voice: "charlie" }));
    expect(res.status).toBe(200);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain(getVoice("charlie").elevenLabsVoiceId);
  });

  it("lets an env var swap a voice", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test");
    vi.stubEnv("ELEVENLABS_VOICE_WILL", "customWillVoice");
    const fetchMock = vi.fn(async () => new Response("mp3", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await POST(req({ text: "hi", voice: "will" }));
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("customWillVoice");
  });
});
