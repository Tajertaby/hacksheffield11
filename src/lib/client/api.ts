// The browser's API client: every call the pages make to the server, plus Clueless's voice. In mock
// mode the same functions answer from the browser, so the UI works with no backend.

/** Client requests for lecture practice, uploads, and speech. */
import type { GapReport, Session, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import type { Progress } from "@/lib/db/progress";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { getVoice, type VoiceKey } from "@/shared/voices";
import { mockCreateSession, mockGetReport, mockGetStudyPack, mockTurn } from "./mock";
import { getVoicePref } from "./voice-pref";

/** Enable the simulated API during local development. */
/** True when NEXT_PUBLIC_MOCK_API is set: everything runs in the browser with the demo lecture. */
export const MOCK = process.env.NEXT_PUBLIC_MOCK_API === "true";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok)
    throw new Error((await res.json().catch(() => null))?.error?.message ?? `Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

/** Retrieve the selected lecture before practice. */
/** Loads a lecture's study pack. */
export async function getStudyPack(lectureId: string): Promise<StudyPack | null> {
  if (MOCK) return mockGetStudyPack(lectureId);
  const res = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}`);
  if (res.status === 404) return null;
  return json(res);
}

/**
 * Upload title/slides/audio for ingest. Uses XHR so we can report upload progress (0..1);
 * once the upload completes the server is still processing, which can take a while.
 */
export function uploadLecture(
  form: FormData,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<StudyPack> {
  const cancelled = () => new DOMException("Upload cancelled", "AbortError");
  if (signal?.aborted) return Promise.reject(cancelled());
  if (MOCK) {
    // Fake a realistic upload + processing delay; the demo never runs ingest live.
    return new Promise((resolve, reject) => {
      let p = 0;
      signal?.addEventListener("abort", () => {
        clearInterval(t);
        reject(cancelled());
      });
      const t = setInterval(() => {
        p = Math.min(1, p + 0.2);
        onProgress?.(p);
        if (p >= 1) {
          clearInterval(t);
          setTimeout(
            () =>
              resolve({
                ...demoPack,
                lectureId: crypto.randomUUID(),
                title: String(form.get("title") || "Practice lecture"),
                createdAt: new Date().toISOString(),
              }),
            2500,
          );
        }
      }, 200);
    });
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    signal?.addEventListener("abort", () => {
      xhr.abort();
      reject(cancelled());
    });
    xhr.open("POST", "/api/lectures");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as StudyPack);
        } catch {
          reject(new Error("The server sent back something we couldn't read."));
        }
      } else {
        let message = `Upload failed (${xhr.status})`;
        try {
          message = (JSON.parse(xhr.responseText) as { error?: { message: string } }).error?.message || message;
        } catch {
          /* not JSON: keep the generic message */
        }
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new Error("Network error. Are you online?"));
    xhr.send(form);
  });
}

/** Start a teaching session for the selected pack. */
/** Starts a teaching session. */
export async function createSession(userId: string, lectureId: string): Promise<Session> {
  if (MOCK) return mockCreateSession(userId, lectureId);
  return json(
    await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, lectureId }),
    }),
  );
}

/** Submit an explanation and report grading progress to the learner. */
/**
 * Sends one turn and returns Clueless's reply; onStatus reports grading, thinking and speaking as
 * they happen.
 */
export async function sendTurn(req: TurnRequest, onStatus?: (stage: string) => void): Promise<TurnResponse> {
  if (MOCK) return mockTurn(req);
  const res = await fetch("/api/turn", {
    method: "POST",
    headers: { "content-type": "application/json", accept: onStatus ? "text/event-stream" : "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/event-stream")) return json(res);
  if (!res.body) throw new Error("Empty turn response");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Turn stream ended early");
      pending += value;
      let boundary;
      while ((boundary = pending.indexOf("\n\n")) >= 0) {
        const frame = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        const [event, line] = frame.split("\n");
        const data = JSON.parse(line.slice(6));
        if (event === "event: status") onStatus?.(data.stage);
        if (event === "event: done") return data as TurnResponse;
        if (event === "event: error") throw new Error(data.message);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/** Retrieve the assessment for a finished session. */
/** Loads a session's gap report. */
export async function getReport(sessionId: string): Promise<GapReport> {
  if (MOCK) return mockGetReport(sessionId);
  return json(await fetch(`/api/report?sessionId=${encodeURIComponent(sessionId)}`));
}

/** Mastery per day for this session's student and lecture; null in mock mode or when it can't load. */
export async function getProgress(sessionId: string): Promise<Progress | null> {
  if (MOCK) return null;
  try {
    return await json(await fetch(`/api/report/progress?sessionId=${encodeURIComponent(sessionId)}`));
  } catch {
    return null;
  }
}

let speechGeneration = 0;
let finishPlayback: (() => void) | null = null;

// One audio element reused for every reply. Phones (iOS Safari especially) only let an element
// play after a tap has "unlocked" it; a fresh element per reply, created after a network fetch,
// would be silently blocked in pocket mode where nobody is tapping.
let player: HTMLAudioElement | null = null;
function getPlayer() {
  player ??= new Audio();
  return player;
}
// A tiny silent WAV, played once during a tap to unlock the shared element.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

/**
 * Call from a tap (entering pocket mode): unlocks the reply player and the browser voice so later
 * replies can play without another tap. Safe to call more than once.
 */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  try {
    const audio = getPlayer();
    if (audio.paused) {
      audio.src = SILENCE;
      void audio.play().catch(() => {});
    }
  } catch {
    /* no audio element support: the browser voice still works */
  }
  try {
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis?.speak(u);
  } catch {
    /* no speech synthesis */
  }
}

/** Cut Clueless off mid-sentence (the pending speak() promise resolves). */
export function stopSpeaking() {
  speechGeneration++;
  finishPlayback?.();
  finishPlayback = null;
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

// Recently spoken audio, so previews and "say that again" don't pay for TTS twice.
const audioCache = new Map<string, string>(); // `${voice}|${text}` -> object URL
const AUDIO_CACHE_MAX = 30;

async function fetchTts(text: string, voice: VoiceKey): Promise<string | null> {
  const key = `${voice}|${text}`;
  const hit = audioCache.get(key);
  if (hit) return hit;
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) return null;
  const url = URL.createObjectURL(await res.blob());
  audioCache.set(key, url);
  if (audioCache.size > AUDIO_CACHE_MAX) {
    const oldest = audioCache.keys().next().value!;
    URL.revokeObjectURL(audioCache.get(oldest)!);
    audioCache.delete(oldest);
  }
  return url;
}

// The language Clueless speaks in (BCP 47), set by the teach page from the lecture's language.
let speechLanguage = "en-GB";
/** Match spoken practice to the lecture language. */
/** Sets the language the browser's fallback voice speaks, to match the lecture. */
export function setSpeechLanguage(tag: string) {
  speechLanguage = tag;
}

/** Browser fallback, shaped per voice so the three still sound different. */
function speakWithBrowser(text: string, voice: VoiceKey): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve();
  const { fallback } = getVoice(voice);
  return new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLanguage;
    const prefix = speechLanguage.slice(0, 2).toLowerCase();
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(prefix));
    // The male/female name hints are English voice names, so they only help in English.
    const match = prefix === "en" ? voices.find((v) => fallback.prefer.test(`${v.name} ${v.lang}`)) : undefined;
    if (match ?? voices[0]) u.voice = (match ?? voices[0])!;
    u.pitch = fallback.pitch;
    u.rate = fallback.rate;
    finishPlayback = resolve;
    u.onend = u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}

/** Use the browser's installed speech engine without requesting cloud audio. */
export async function speakLocally(text: string, voice: VoiceKey = getVoicePref()): Promise<void> {
  stopSpeaking();
  const generation = speechGeneration;
  await speakWithBrowser(text, voice);
  if (generation === speechGeneration) finishPlayback = null;
}

/** Speak as Clueless in the chosen voice: ElevenLabs via /api/tts, else the browser's speechSynthesis. */
export async function speak(text: string, voice: VoiceKey = getVoicePref()): Promise<void> {
  stopSpeaking(); // never talk over ourselves (e.g. two previews)
  const generation = speechGeneration;
  if (!MOCK) {
    try {
      const url = await fetchTts(text, voice);
      if (generation !== speechGeneration) return;
      if (url) {
        const audio = getPlayer();
        audio.src = url;
        await new Promise<void>((resolve, reject) => {
          finishPlayback = () => {
            audio.pause();
            resolve();
          };
          audio.onended = () => resolve();
          audio.onerror = () => reject(new Error("Audio playback failed"));
          audio.play().catch(reject);
        });
        if (generation === speechGeneration) finishPlayback = null;
        return;
      }
    } catch {
      // fall through to speechSynthesis
    }
  }
  if (generation !== speechGeneration) return;
  await speakWithBrowser(text, voice);
  if (generation === speechGeneration) finishPlayback = null;
}
