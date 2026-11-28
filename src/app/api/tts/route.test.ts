// Any non-2xx here makes the client fall back to speechSynthesis, so the statuses matter.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const post = (body: unknown) =>
  POST(new Request("http://test/api/tts", { method: "POST", body: JSON.stringify(body) }));

const fetchMock = vi.fn();

beforeEach(() => {
  process.env.ELEVENLABS_API_KEY = "test-key";
  delete process.env.ELEVENLABS_VOICE_ID;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ELEVENLABS_API_KEY;
});

describe("POST /api/tts", () => {
  it("503s without an API key, without calling ElevenLabs", async () => {
    delete process.env.ELEVENLABS_API_KEY;
    expect((await post({ text: "hi" })).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("400s without text", async () => {
    expect((await post({ text: "   " })).status).toBe(400);
    expect((await post(null)).status).toBe(400);
  });

  it("streams ElevenLabs audio back, capping the text it sends", async () => {
    fetchMock.mockResolvedValue(new Response("mp3-bytes", { status: 200 }));
    const res = await post({ text: "x".repeat(1000) });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(await res.text()).toBe("mp3-bytes");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/v1/text-to-speech/");
    expect(init.headers["xi-api-key"]).toBe("test-key");
    expect(JSON.parse(init.body).text).toHaveLength(400);
  });

  it("502s when ElevenLabs errors or is unreachable", async () => {
    fetchMock.mockResolvedValue(new Response("quota exceeded", { status: 401 }));
    expect((await post({ text: "hi" })).status).toBe(502);
    fetchMock.mockRejectedValue(new Error("timeout"));
    expect((await post({ text: "hi" })).status).toBe(502);
  });
});
