"use client";

/** Hands-free playback and spoken commands for the lecture tutor. */

import { useEffect, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { speak, stopSpeaking } from "@/lib/client/api";
import { earcon, isRepeatCommand } from "@/lib/client/pocket";
import RecordedAnswer from "./RecordedAnswer";
import PocketView from "./PocketView";

/** Read the tutor prompt before opening the mic so it never transcribes its own question. */
export default function TutorPocket({
  pack,
  index,
  prompt,
  busy,
  error,
  onAnswer,
  onReady,
  onExit,
}: {
  pack: StudyPack;
  index: number;
  prompt: string;
  busy: boolean;
  error: string;
  onAnswer: (answer: string) => void;
  onReady: () => void;
  onExit: () => void;
}) {
  const [playback, setPlayback] = useState(0);
  const [finished, setFinished] = useState(-1);
  const listening = !busy && finished === playback;
  function replay() {
    setPlayback((n) => n + 1);
  }
  useEffect(() => {
    if (busy) return;
    let active = true;
    const timer = window.setTimeout(
      () =>
        void speak(prompt).then(() => {
          if (active) {
            setFinished(playback);
            earcon("listen");
          }
        }),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      active = false;
      stopSpeaking();
    };
  }, [busy, playback, prompt]);
  function heard(text: string) {
    const command = text.trim().replace(/[.!?]+$/, "");
    if (isRepeatCommand(command)) return replay();
    if (/^(?:i(?:['’]m| am) )?ready to teach$/i.test(command)) return onReady();
    earcon("send");
    onAnswer(text);
  }
  return (
    <PocketView
      pack={pack}
      conceptIdx={index}
      doneCount={index}
      name="Tutor"
      sessionId={null}
      state={busy ? "thinking" : listening ? "listening" : "speaking"}
      transcript=""
      lastReply={prompt}
      flash={null}
      onExit={onExit}
      onTap={stopSpeaking}
      onReplay={busy ? undefined : replay}
      recordingFallback={listening && <RecordedAnswer handsFree onText={heard} />}
      footerAction={
        <>
          {error && <p role="alert">{error}</p>}
          <button className="mt-3 rounded-lg border px-4 py-2" onClick={onReady}>
            I’m ready to teach
          </button>
          <p className="mt-2 text-sm text-zinc-300">You can also say “I’m ready to teach” or “say that again”.</p>
        </>
      }
    />
  );
}
