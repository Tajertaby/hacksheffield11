import { afterEach, expect, it, vi } from "vitest";
import { speak, stopSpeaking } from "./api";

afterEach(() => {
  stopSpeaking();
  vi.unstubAllGlobals();
});

it("uses the browser voice when media playback rejects", async () => {
  const browserSpeak = vi.fn((utterance) => utterance.onend());
  vi.stubGlobal("window", { speechSynthesis: { getVoices: () => [], cancel: vi.fn(), speak: browserSpeak } });
  vi.stubGlobal("SpeechSynthesisUtterance", class {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("audio")),
  );
  vi.stubGlobal(
    "Audio",
    class {
      play() {
        return Promise.reject(new Error("blocked"));
      }
    },
  );
  await speak("Playback regression", "jess");
  expect(browserSpeak).toHaveBeenCalledOnce();
});

it("stopping while audio downloads suppresses late playback", async () => {
  let finish!: (res: Response) => void;
  vi.stubGlobal(
    "fetch",
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  const audio = vi.fn();
  vi.stubGlobal("Audio", audio);
  const speaking = speak("Pending download", "will");
  stopSpeaking();
  finish(new Response("audio"));
  await speaking;
  expect(audio).not.toHaveBeenCalled();
});
