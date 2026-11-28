"use client";

/** Keep tutor dialogue and evidence separate from the novice teaching assessment. */

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import TutorPocket from "./TutorPocket";
import type { StudyPack } from "@/shared/contract";
import { noEvidence, openingQuestion, type TutorEvidence, type TutorMessage, type TutorReply } from "@/shared/tutor";

/** Track the current topic across typed and hands-free turns until the student switches roles. */
export default function LectureTutor({
  pack,
  character,
  onStart,
  pocket,
  onPocket,
}: {
  pack: StudyPack;
  character: string;
  pocket: boolean;
  onPocket: (enabled: boolean) => void;
  onStart: (completed: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  const topic = pack.concepts[index];
  const [messages, setMessages] = useState<TutorMessage[]>(() => [
    { role: "tutor", text: openingQuestion(pack.lectureId, topic) },
  ]);
  const [evidence, setEvidence] = useState<TutorEvidence>(noEvidence);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const leaving = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  function switchRoles(completed: boolean) {
    if (leaving.current) return;
    leaving.current = true;
    active.current?.abort();
    setBusy(true);
    onStart(completed);
  }
  async function answer(raw: string) {
    const text = raw.trim().slice(0, 2400);
    if (!text || active.current || leaving.current) return;
    const controller = new AbortController();
    active.current = controller;
    const dialogue: TutorMessage[] = [...messages, { role: "student", text }];
    setBusy(true);
    setError("");
    setDraft(text);
    try {
      const result = await fetch("/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          lectureId: pack.lectureId,
          conceptId: topic.id,
          evidence,
          history: dialogue.slice(-12),
        }),
      });
      if (!result.ok) throw new Error((await result.json()).error.message);
      const turn: TutorReply = await result.json();
      if (controller.signal.aborted) return;
      setDraft("");
      if (turn.evidence.explained && turn.evidence.applied) {
        const next = pack.concepts[index + 1];
        if (!next) {
          switchRoles(true);
          return;
        }
        setIndex(index + 1);
        setEvidence(noEvidence);
        setMessages([{ role: "tutor", text: openingQuestion(pack.lectureId, next) }]);
      } else {
        setEvidence(turn.evidence);
        setMessages([...dialogue, { role: "tutor", text: turn.reply }]);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Couldn’t reach the tutor.");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (pocket)
    return (
      <TutorPocket
        key={`${index}-${messages.length}-${busy}`}
        pack={pack}
        index={index}
        prompt={messages[messages.length - 1].text}
        busy={busy}
        error={error}
        onAnswer={answer}
        onReady={() => switchRoles(false)}
        onExit={() => onPocket(false)}
      />
    );
  return (
    <main className="page max-w-2xl space-y-5">
      <header>
        <p className="text-sm text-zinc-600">
          {pack.title} · Topic {index + 1} of {pack.concepts.length}
        </p>
        <h1 className="text-3xl font-bold">Learn with the tutor</h1>
        <button className="btn btn-secondary my-2" onClick={() => onPocket(true)}>
          Pocket mode
        </button>
        <p className="mt-1 font-semibold">{topic.name}</p>
      </header>
      <div role="log" aria-label="Tutor conversation" className="max-h-[48dvh] space-y-3 overflow-auto">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "tutor" ? "card p-4" : "ml-6 rounded-lg bg-violet-100 p-4"}>
            <strong>{m.role === "tutor" ? "Tutor" : "You"}</strong>
            <p className="whitespace-pre-line">{m.text}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void answer(draft);
        }}
        className="space-y-2"
      >
        <label className="field">
          Your answer
          <textarea
            className="input"
            rows={2}
            maxLength={2400}
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button className="btn btn-primary" disabled={busy || !draft.trim()}>
          Send answer
        </button>
      </form>
      <p role="status">{busy ? "One moment…" : error}</p>
      <div className="border-t border-rule pt-4">
        <button className="btn btn-secondary" onClick={() => switchRoles(false)}>
          <Image src="/teacher-purple.png" alt="" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" />
          I’m ready to teach
        </button>
        <p className="mt-1 text-sm text-zinc-600">Switch to teaching {character}.</p>
      </div>
    </main>
  );
}
