// Client-side API wrapper. Every page talks to the backend through here, so
// NEXT_PUBLIC_MOCK_API=true swaps the whole backend for the in-browser mock.
import type { GapReport, Session, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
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

export async function uploadLecture(form: FormData): Promise<StudyPack> {
  if (MOCK) return mockGetStudyPack("demo-hash-maps")!;
  return json(await fetch("/api/lectures", { method: "POST", body: form }));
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
          audio.onended = audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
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
