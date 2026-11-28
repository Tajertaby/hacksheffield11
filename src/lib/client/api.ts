// Client-side API wrapper. Every page talks to the backend through here, so
// NEXT_PUBLIC_MOCK_API=true swaps the whole backend for the in-browser mock.
import type { GapReport, Session, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { mockCreateSession, mockGetReport, mockGetStudyPack, mockTurn } from "./mock";

export const MOCK = process.env.NEXT_PUBLIC_MOCK_API === "true";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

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
export function uploadLecture(form: FormData, onProgress?: (fraction: number) => void): Promise<StudyPack> {
  if (MOCK) {
    // Fake a realistic upload + processing delay; the demo never runs ingest live.
    return new Promise((resolve) => {
      let p = 0;
      const t = setInterval(() => {
        p = Math.min(1, p + 0.2);
        onProgress?.(p);
        if (p >= 1) {
          clearInterval(t);
          setTimeout(() => resolve(demoPack), 2500);
        }
      }, 200);
    });
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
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
        reject(new Error(xhr.responseText || `Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error. Are you online?"));
    xhr.send(form);
  });
}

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

export async function sendTurn(req: TurnRequest): Promise<TurnResponse> {
  if (MOCK) return mockTurn(req);
  return json(
    await fetch("/api/turn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    }),
  );
}

export async function getReport(sessionId: string): Promise<GapReport> {
  if (MOCK) return mockGetReport(sessionId);
  return json(await fetch(`/api/report?sessionId=${encodeURIComponent(sessionId)}`));
}

let currentAudio: { audio: HTMLAudioElement; done: () => void } | null = null;

/** Cut Clueless off mid-sentence (the pending speak() promise resolves). */
export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.audio.pause();
    currentAudio.done();
    currentAudio = null;
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}

/** Speak text via /api/tts (ElevenLabs), falling back to the browser's speechSynthesis. */
export async function speak(text: string): Promise<void> {
  if (!MOCK) {
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        await new Promise<void>((resolve) => {
          currentAudio = { audio, done: resolve };
          audio.onended = audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
        currentAudio = null;
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // fall through to speechSynthesis
    }
  }
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.onend = u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}
