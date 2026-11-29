"use client";

// Keep the optional tutor check separate from graded teaching turns. The answer can be typed or
// spoken: live captions where the browser has speech recognition, a recorded clip otherwise.

import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking } from "@/lib/client/api";
import { useSpeechRecognition } from "@/lib/client/useSpeechRecognition";
import type { StudyPack } from "@/shared/contract";
import { noEvidence, type TutorReply } from "@/shared/tutor";
import RecordedAnswer from "./RecordedAnswer";
import TutorPocket from "./TutorPocket";

/** One concept and one check before resuming the same teaching turn. */
export default function LectureTutor({
  pack,
  index,
  character,
  spoken,
  readAloud,
  pocket,
  cloudAvailable,
  onPocket,
  onReturn,
}: {
  pack: StudyPack;
  index: number;
  character: string;
  spoken: boolean;
  readAloud: boolean;
  pocket: boolean;
  cloudAvailable: boolean;
  onPocket: (enabled: boolean) => void;
  onReturn: (feedback: string) => void;
}) {
  const topic = pack.concepts[index];
  const question = topic.naiveQuestions[0] || `How would you explain ${topic.name} using an example?`;
  const prompt = `${topic.summary}\n\n${question}`;
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const stt = useSpeechRecognition();
  // What was typed before the mic started, so live captions add to it instead of replacing it.
  const [typedBeforeMic, setTypedBeforeMic] = useState("");
  const joined = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(" ");
  async function toggleMic() {
    if (stt.listening) {
      const heard = await stt.stop();
      setDraft(joined(typedBeforeMic, heard));
      return;
    }
    stopSpeaking(); // the mic should hear the student, not a voice still reading aloud
    setTypedBeforeMic(draft);
    stt.start();
  }
  // Live captions show in the box while the student talks.
  const shown = stt.listening ? joined(typedBeforeMic, stt.transcript) : draft;
  const liveMic = stt.supported && !stt.networkFailed;

  useEffect(() => {
    if (pocket || !spoken || !readAloud) return;
    void speak(prompt);
    return stopSpeaking;
  }, [pocket, spoken, readAloud, prompt]);

  function back() {
    active.current?.abort();
    if (stt.listening) void stt.stop();
    onReturn("");
  }

  async function answer(raw: string) {
    const text = raw.trim();
    if (!text || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    let feedback = `Compare your answer with the lecture. ${topic.summary}`;
    if (cloudAvailable) {
      try {
        const result = await fetch("/api/tutor", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            lectureId: pack.lectureId,
            conceptId: topic.id,
            evidence: noEvidence,
            history: [
              { role: "tutor", text: prompt.slice(0, 2400) },
              { role: "student", text: text.slice(0, 2400) },
            ],
          }),
        });
        if (result.ok) feedback = ((await result.json()) as TutorReply).reply;
      } catch {
        // The lecture remains available for self-checking if the tutor goes offline.
      }
    }
    if (!controller.signal.aborted) onReturn(feedback);
  }

  if (pocket)
    return (
      <TutorPocket
        pack={pack}
        index={index}
        prompt={prompt}
        busy={busy}
        error=""
        onAnswer={answer}
        onReady={back}
        onExit={() => onPocket(false)}
      />
    );

  return (
    <main className="page mx-auto max-w-2xl text-ink">
      <p className="text-sm font-semibold">Tutor</p>
      <h1 className="mb-4 text-2xl font-bold">{topic.name}</h1>
      <p className="mb-5">{topic.summary}</p>
      {spoken && cloudAvailable && !busy && <RecordedAnswer onText={(text) => void answer(text)} />}
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          // Sending while the mic is on: stop it first and send everything that was heard.
          const text = stt.listening ? joined(typedBeforeMic, await stt.stop()) : draft;
          setDraft(text);
          void answer(text);
        }}
      >
        <label htmlFor="tutor-check" className="font-semibold">
          {question}
        </label>
        <div className="flex items-stretch gap-2">
          <textarea
            id="tutor-check"
            autoFocus
            rows={3}
            maxLength={2400}
            value={shown}
            readOnly={stt.listening}
            onChange={(e) => setDraft(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-rule bg-white p-3"
          />
          {liveMic && (
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={busy}
              aria-pressed={stt.listening}
              aria-label={stt.listening ? "Stop the microphone" : "Answer with the microphone"}
              title={stt.listening ? "Stop the microphone" : "Answer with the microphone"}
              className={`flex w-14 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${
                stt.listening ? "animate-pulse bg-red-600 text-white" : "bg-ink text-white hover:bg-ink-soft"
              }`}
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                {stt.listening ? (
                  <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
                ) : (
                  <>
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>
          )}
        </div>
        <p role="status" className="text-sm text-zinc-600">
          {stt.listening ? "Listening… tap the square to stop. You can edit the text before sending." : ""}
        </p>
        {stt.error && <p className="text-sm text-red-600">{stt.error}</p>}
        {/* No live captions in this browser (or they failed): record a clip and transcribe it instead. */}
        {!liveMic && cloudAvailable && !spoken && (
          <div className="flex flex-col items-start gap-2">
            <RecordedAnswer onText={(heard) => setDraft((d) => joined(d, heard))} />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={busy || !shown.trim()}>
            {busy ? "Checking…" : "Check my answer"}
          </button>
          <button type="button" onClick={back} className="btn btn-secondary">
            Back to {character}
          </button>
          {cloudAvailable && (
            <button type="button" className="btn btn-secondary" onClick={() => onPocket(true)}>
              Pocket mode
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
