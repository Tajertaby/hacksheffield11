"use client";

// Fact Catcher, the arcade game. A statement from your lecture appears above the play area, and a
// FACT and a MYTH answer fall from the top: slide the basket under the right one. Three lives, a
// combo multiplier, and the answers fall faster each round. The moving parts are drawn with Kaplay
// (fact-catcher-game.ts); the statement, score and lives are plain page text so they stay readable.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { dealer, LIVES } from "@/lib/client/fact-catcher";
import { readLocal, writeLocal } from "@/lib/client/local-store";
import { multiplier, RELAXED_KEY, SOUND_KEY, type Card } from "@/lib/client/myth-or-fact";
import { earcon } from "@/lib/client/pocket";
import { usePack } from "@/lib/client/usePack";
import Confetti from "@/components/teach/Confetti";
import { startFactCatcher, type RoundResult } from "./fact-catcher-game";

const bestKey = (id: string) => `clueless:catcher-best:${id}`;

type Phase = "intro" | "playing" | "done";

/** Intro, the game itself, and the results screen. */
export default function FactCatcher({ lectureId }: { lectureId: string }) {
  const pack = usePack(lectureId);
  const [phase, setPhase] = useState<Phase>("intro");
  const [relaxed, setRelaxed] = useState(false);
  const [sound, setSound] = useState(true);
  const [best, setBest] = useState(0);
  const [card, setCard] = useState<Card | null>(null);
  const [last, setLast] = useState<RoundResult | null>(null);
  const [rounds, setRounds] = useState(0);
  const [misses, setMisses] = useState<Card[]>([]);
  const [newBest, setNewBest] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [game, setGame] = useState(0); // bumped to start a fresh game
  const canvas = useRef<HTMLCanvasElement>(null);
  const next = useMemo(() => (pack ? dealer(pack) : null), [pack]);

  useEffect(() => {
    // Browser-only settings and best score, read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRelaxed(readLocal(RELAXED_KEY) === "1");
    setSound(readLocal(SOUND_KEY) !== "0");
    setBest(Number(readLocal(bestKey(lectureId))) || 0);
  }, [lectureId]);

  // Runs one game while playing; leaving the phase (or the page) stops Kaplay and frees the canvas.
  useEffect(() => {
    if (phase !== "playing" || !canvas.current || !next) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    let final = 0;
    void startFactCatcher(
      canvas.current,
      { relaxed, reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches },
      {
        nextCard: next,
        onRound: (c, n) => {
          setCard(c);
          setRounds(n);
        },
        onResult: (r, c) => {
          setLast(r);
          final = r.score;
          if (r.outcome !== "right") setMisses((m) => (m.some((x) => x.text === c.text) ? m : [...m, c]));
          if (sound) earcon(r.outcome === "right" ? "caught" : "send");
        },
        onGameOver: () => {
          const previous = Number(readLocal(bestKey(lectureId))) || 0;
          if (final > previous) {
            writeLocal(bestKey(lectureId), String(final));
            setBest(final);
            setNewBest(true);
            setConfetti((n) => n + 1);
          }
          setPhase("done");
        },
      },
    ).then((s) => {
      if (cancelled) s();
      else stop = s;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
    // `game` restarts it for "Play again"; settings are fixed for the length of a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, game, next]);

  function start() {
    setCard(null);
    setLast(null);
    setRounds(0);
    setMisses([]);
    setNewBest(false);
    setGame((g) => g + 1);
    setPhase("playing");
  }

  if (pack === undefined) return <p className="p-8 text-center text-zinc-500">Loading lecture…</p>;
  if (pack === null) {
    return (
      <main className="page max-w-xl">
        <p className="mb-4">We couldn&apos;t find that lecture on this device or online.</p>
        <Link href="/current-lesson" className="btn btn-primary">
          My current lesson
        </Link>
      </main>
    );
  }

  const score = last?.score ?? 0;
  const lives = last?.lives ?? LIVES;
  const streak = last?.streak ?? 0;

  if (phase === "intro") {
    return (
      <main className="page flex max-w-2xl flex-col gap-5">
        <div>
          <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">Arcade</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Fact Catcher</h1>
          <p className="mt-1 text-zinc-600">{pack.title}</p>
        </div>
        <ul className="card space-y-2 p-5 text-sm">
          <li>📜 A statement from the lecture appears. Two answers fall: FACT and MYTH.</li>
          <li>🧺 Slide the basket under the right one with ← → (or A and D), or drag with your finger or mouse.</li>
          <li>❤️ Three lives. Catch the wrong answer or let both fall and you lose one. It speeds up as you go.</li>
        </ul>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={relaxed}
              onChange={(e) => {
                setRelaxed(e.target.checked);
                writeLocal(RELAXED_KEY, e.target.checked ? "1" : "0");
              }}
            />
            Relaxed mode (slow and steady)
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                writeLocal(SOUND_KEY, e.target.checked ? "1" : "0");
              }}
            />
            Sound
          </label>
        </div>
        {best > 0 && (
          <p className="text-sm text-zinc-600">
            Your best: <strong className="text-ink tabular-nums">{best}</strong>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={start} className="btn btn-primary min-h-12 px-8 text-lg">
            Start
          </button>
          <Link href={`/play/${encodeURIComponent(lectureId)}`} className="text-sm underline">
            Rather tap through cards? Play Myth or Fact
          </Link>
        </div>
      </main>
    );
  }

  if (phase === "done") {
    return (
      <main className="page flex max-w-xl flex-col gap-5">
        <Confetti burst={confetti} />
        <div className="card p-6 text-center">
          <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">
            {newBest ? "🏆 New best!" : "Game over"}
          </p>
          <p className="mt-1 text-6xl font-extrabold tabular-nums">{score}</p>
          <p className="mt-2 text-zinc-600">
            {rounds} {rounds === 1 ? "statement" : "statements"}
            {!newBest && best > 0 && ` · your best ${best}`}
          </p>
        </div>
        {misses.length > 0 && (
          <section aria-labelledby="catcher-misses" className="space-y-3">
            <h2 id="catcher-misses" className="text-lg font-bold">
              Worth another look
            </h2>
            <ul className="space-y-2">
              {misses.map((m) => (
                <li key={m.text} className="card p-4 text-sm">
                  <p className={`font-bold ${m.isFact ? "text-tick" : "text-pen"}`}>
                    {m.isFact ? "✓ Fact" : "✗ Myth"} · {m.conceptName}
                  </p>
                  <p className="mt-1">{m.text}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={start} className="btn btn-primary min-h-11">
            Play again
          </button>
          <Link href={`/teach/${encodeURIComponent(lectureId)}`} className="btn btn-secondary min-h-11">
            Teach it to Clueless
          </Link>
        </div>
      </main>
    );
  }

  const mult = multiplier(streak);
  return (
    <main className="page flex max-w-2xl flex-col gap-3">
      <div className="flex items-center justify-between text-sm font-semibold">
        <span aria-label={`${lives} of ${LIVES} lives left`} className="text-lg tracking-widest">
          {"❤️".repeat(Math.max(0, lives))}
          <span className="opacity-25">{"🤍".repeat(Math.max(0, LIVES - lives))}</span>
        </span>
        <span className="flex items-center gap-3">
          {mult > 1 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-700">🔥 ×{mult}</span>}
          <span className="text-lg tabular-nums">{score}</span>
        </span>
      </div>
      <div className="card flex min-h-24 flex-col justify-center p-4" aria-live="polite">
        {card ? (
          <>
            <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{card.conceptName}</p>
            <p className="font-serif text-xl leading-snug">{card.text}</p>
          </>
        ) : (
          <p className="text-zinc-500">Get ready…</p>
        )}
      </div>
      <div className="overflow-hidden rounded-2xl border border-timber" style={{ aspectRatio: "640 / 440" }}>
        <canvas
          ref={canvas}
          className="block h-full w-full touch-none"
          aria-label="Play area: move the basket under FACT or MYTH"
        />
      </div>
      <p className="text-center text-xs text-zinc-500">← → or A / D to move · or drag</p>
    </main>
  );
}
