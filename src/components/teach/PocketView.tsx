"use client";

// Pocket mode: a dark, voice-only screen with big tap targets, for teaching while walking or with
// the phone in a pocket.

/** Shared full-screen controls for learning and teaching without watching the screen. */
import Link from "next/link";
import type { StudyPack } from "@/shared/contract";
import { speak } from "@/lib/client/api";
import SpeakerIcon from "./SpeakerIcon";

/** What pocket mode is doing, which decides the colour, icon and hint shown. */
export type PocketState = "speaking" | "thinking" | "listening" | "idle" | "complete";

const LOOK: Record<PocketState, { ring: string; icon: string; label: string; hint: string }> = {
  speaking: { ring: "bg-violet-600", icon: "🗣️", label: "Clueless is talking", hint: "Tap to skip" },
  thinking: { ring: "bg-zinc-700 animate-pulse", icon: "💭", label: "Clueless is thinking", hint: "" },
  listening: { ring: "bg-red-600 animate-pulse", icon: "🎙️", label: "Listening", hint: "Pause to send, or tap" },
  idle: { ring: "bg-white text-black", icon: "🎙️", label: "Your turn", hint: "Tap to talk" },
  complete: { ring: "bg-emerald-600", icon: "🎉", label: "Session complete", hint: "" },
};

function CompleteBody({ ring, icon }: { ring: string; icon: string }) {
  return (
    <>
      <span className={`flex h-48 w-48 items-center justify-center rounded-full text-7xl ${ring}`}>{icon}</span>
      <span className="text-3xl font-bold">Done!</span>
      <span className="text-xl text-zinc-300">Tap to see your gap report</span>
    </>
  );
}

/** Show the current speaker, microphone state and progress for one pocket session. */
/** Hands-free loop: Clueless speaks, then listens; a tap anywhere stops or replays. */
export default function PocketView({
  pack,
  conceptIdx,
  doneCount,
  state,
  transcript,
  lastReply,
  flash,
  sessionId,
  onShowReport,
  recordingFallback,
  onTap,
  onExit,
  onReplay,
  footerAction,
  name = "Clueless",
}: {
  pack: StudyPack;
  conceptIdx: number;
  doneCount: number;
  state: PocketState;
  transcript: string;
  lastReply: string;
  flash: string | null;
  sessionId: string | null;
  /** When set, the report is shown in place instead of navigating (offline sessions). */
  onShowReport?: () => void;
  recordingFallback?: React.ReactNode;
  onTap: () => void;
  onExit: () => void;
  onReplay?: () => void;
  footerAction?: React.ReactNode;
  name?: string;
}) {
  const look = { ...LOOK[state], label: LOOK[state].label.replace("Clueless", name) };
  const concept = pack.concepts[conceptIdx];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <header className="flex items-center justify-between p-4">
        <div>
          <p className="text-sm text-zinc-400">
            Pocket mode, idea {Math.min(doneCount + 1, pack.concepts.length)} of {pack.concepts.length}
          </p>
          <p className="text-lg font-semibold">{concept?.name}</p>
        </div>
        <button onClick={onExit} className="min-h-11 rounded-lg border border-zinc-600 px-4 py-2 text-sm">
          Exit pocket mode
        </button>
      </header>

      <div className="flex gap-1 px-4" aria-hidden>
        {pack.concepts.map((c, i) => (
          <div
            key={c.id}
            className={`h-1.5 flex-1 rounded-full ${i < doneCount ? "bg-emerald-500" : i === conceptIdx ? "bg-white" : "bg-zinc-800"}`}
          />
        ))}
      </div>

      {state === "complete" ? (
        onShowReport ? (
          <button
            onClick={onShowReport}
            className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center"
          >
            <CompleteBody ring={look.ring} icon={look.icon} />
          </button>
        ) : (
          <Link
            href={`/report/${encodeURIComponent(sessionId ?? "")}`}
            className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center"
          >
            <CompleteBody ring={look.ring} icon={look.icon} />
          </Link>
        )
      ) : recordingFallback ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">{recordingFallback}</div>
      ) : (
        <button
          onClick={onTap}
          disabled={state === "thinking"}
          aria-label={`${look.label}. ${look.hint}`}
          className="flex flex-1 flex-col items-center justify-center gap-6 p-6 outline-none"
        >
          <span
            className={`flex h-48 w-48 items-center justify-center rounded-full text-7xl transition ${look.ring}`}
            aria-hidden
          >
            {look.icon}
          </span>
          <span className="text-3xl font-bold" role="status" aria-live="assertive">
            {flash ?? look.label}
          </span>
          {look.hint && <span className="text-lg text-zinc-400">{look.hint}</span>}
        </button>
      )}

      <footer className="min-h-32 p-6 text-center text-xl leading-snug" aria-live="polite">
        {state === "listening" && transcript ? (
          <p className="text-zinc-300">“{transcript}”</p>
        ) : (
          lastReply && (
            <div className="flex items-center justify-center gap-3">
              <p className="text-zinc-100">{lastReply}</p>
              <button
                type="button"
                aria-label={`Replay ${name}’s last message`}
                disabled={state === "thinking"}
                title="Replay last message"
                onClick={onReplay ?? (() => void speak(lastReply))}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-white"
              >
                <SpeakerIcon className="h-5 w-5" />
              </button>
            </div>
          )
        )}
        {footerAction}
      </footer>
    </div>
  );
}
