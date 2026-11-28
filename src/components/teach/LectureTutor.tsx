"use client";

/** Keep tutor dialogue and evidence separate from the novice teaching assessment. */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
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
  const conversation = useRef<HTMLDivElement>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const log = conversation.current;
    if (log) log.scrollTop = log.scrollHeight;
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
    <main className="page text-ink">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-5 sm:mb-7">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-semibold break-words text-zinc-600">{pack.title}</p>
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">Learn with the tutor</h1>
        </div>
        <button className="btn btn-secondary min-h-11" onClick={() => onPocket(true)}>
          Pocket mode
        </button>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.42fr)]">
        <section
          aria-labelledby="tutor-topic"
          className="min-w-0 overflow-hidden rounded-2xl border border-rule bg-white shadow-sm"
        >
          <header className="flex items-center gap-4 border-b border-rule bg-violet-50 px-5 py-5 sm:px-7">
            <Image src="/book.png" alt="" width={56} height={56} className="size-12 shrink-0 sm:size-14" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-600">
                Topic {index + 1} of {pack.concepts.length}
              </p>
              <h2 id="tutor-topic" className="mt-0.5 text-xl leading-tight font-bold break-words sm:text-2xl">
                {topic.name}
              </h2>
            </div>
          </header>
          <div
            ref={conversation}
            role="log"
            aria-label="Tutor conversation"
            tabIndex={0}
            className="flex max-h-[45dvh] min-h-40 flex-col gap-4 overflow-y-auto px-5 py-6 sm:min-h-52 sm:px-7"
          >
            {messages.map((message, i) => (
              <div key={i} className={message.role === "tutor" ? "max-w-[95%] self-start" : "max-w-[90%] self-end"}>
                <p className={`mb-1 text-sm font-bold text-zinc-600 ${message.role === "student" ? "text-right" : ""}`}>
                  {message.role === "tutor" ? "Tutor" : "You"}
                </p>
                <p
                  className={`rounded-xl px-4 py-3 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line ${message.role === "tutor" ? "rounded-tl-sm bg-paper" : "rounded-tr-sm bg-violet-100"}`}
                >
                  {message.text}
                </p>
              </div>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void answer(draft);
            }}
            className="space-y-3 border-t border-rule p-5 sm:px-7"
          >
            <label className="field">
              Your answer
              <textarea
                className="input w-full resize-y"
                rows={2}
                maxLength={2400}
                value={draft}
                disabled={busy}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <p role="status" className="me-auto text-sm text-zinc-600">
                {busy ? "One moment…" : error}
              </p>
              <button className="btn btn-primary min-h-11" disabled={busy || !draft.trim()}>
                Send answer
              </button>
            </div>
          </form>
        </section>
        <aside className="min-w-0 space-y-5">
          <section className="rounded-xl border border-rule bg-white p-5" aria-labelledby="tutor-outline">
            <h2 id="tutor-outline" className="text-lg font-bold">
              Lesson outline
            </h2>
            <ol className="mt-3 space-y-1">
              {pack.concepts.map((concept, i) => (
                <li
                  key={concept.id}
                  aria-current={i === index ? "step" : undefined}
                  className={`flex items-baseline gap-3 rounded-md px-2.5 py-2 text-sm ${i === index ? "bg-violet-100 font-bold" : "text-zinc-600"}`}
                >
                  <span aria-hidden className="min-w-4 shrink-0 text-center font-semibold tabular-nums">
                    {i < index ? "✓" : i + 1}
                  </span>
                  <span className="min-w-0 break-words">
                    {i < index && <span className="sr-only">Completed: </span>}
                    {concept.name}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <div className="rounded-xl border border-rule bg-paper p-5">
            <p className="mb-3 font-bold">Teach {character}</p>
            <button className="btn btn-secondary min-h-11" onClick={() => switchRoles(false)}>
              <Image
                src="/teacher-purple.png"
                alt=""
                width={20}
                height={20}
                className="h-5 w-5 shrink-0 object-contain"
              />
              I’m ready to teach
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
