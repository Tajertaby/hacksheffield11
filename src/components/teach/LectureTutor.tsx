"use client";

// Keep the optional tutor check separate from graded teaching turns.

import { useEffect, useRef, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { noEvidence, type TutorReply } from "@/shared/tutor";
import TutorPocket from "./TutorPocket";

/** One concept and one check before resuming the same teaching turn. */
export default function LectureTutor({
  pack,
  index,
  character,
  pocket,
  cloudAvailable,
  onPocket,
  onReturn,
}: {
  pack: StudyPack;
  index: number;
  character: string;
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

  function back() {
    active.current?.abort();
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
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void answer(draft);
        }}
      >
        <label htmlFor="tutor-check" className="font-semibold">
          {question}
        </label>
        <textarea
          id="tutor-check"
          autoFocus
          rows={3}
          maxLength={2400}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="rounded-lg border border-rule p-3"
        />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()}>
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
