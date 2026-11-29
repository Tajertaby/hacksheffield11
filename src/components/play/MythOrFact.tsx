"use client";

// The Myth or Fact game. Ten statements from your lecture, one at a time: tap, swipe or use the
// arrow keys to say myth or fact before the timer runs out. Right answers in a row build a combo
// multiplier, and your best score for each lecture is kept on this device. Relaxed mode turns the
// timer off for anyone who needs more time to read.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { getStudyPack } from "@/lib/client/api";
import { cachePack, getCachedPack } from "@/lib/client/identity";
import { buildDeck, multiplier, pointsFor, SECONDS_PER_CARD, type Card } from "@/lib/client/myth-or-fact";
import { earcon } from "@/lib/client/pocket";
import Confetti from "@/components/teach/Confetti";

const RELAXED_KEY = "clueless:myth-relaxed";
const SOUND_KEY = "clueless:myth-sound";
const bestKey = (id: string) => `clueless:myth-best:${id}`;
const FEEDBACK_MS = 1100;
const SWIPE_PX = 90;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* only for this visit */
  }
};

type Phase = "intro" | "playing" | "done";

/** Loads the lecture (saved copy first, so it works offline) and runs a round. */
export default function MythOrFact({ lectureId }: { lectureId: string }) {
  const [pack, setPack] = useState<StudyPack | null | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>("intro");
  const [deck, setDeck] = useState<Card[]>([]);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [right, setRight] = useState(0);
  const [misses, setMisses] = useState<Card[]>([]);
  const [feedback, setFeedback] = useState<{ correct: boolean; points: number } | null>(null);
  const [timeLeft, setTimeLeft] = useState(1);
  const [relaxed, setRelaxed] = useState(false);
  const [sound, setSound] = useState(true);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const saved = getCachedPack(lectureId);
    // Browser-only state, read after mount: saved settings and best score.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRelaxed(read(RELAXED_KEY) === "1");
    setSound(read(SOUND_KEY) !== "0");
    setBest(Number(read(bestKey(lectureId))) || 0);
    if (saved) {
      setPack(saved);
      return;
    }
    getStudyPack(lectureId)
      .then((p) => {
        if (!active) return;
        if (p) cachePack(p);
        setPack(p);
      })
      .catch(() => active && setPack(null));
    return () => {
      active = false;
    };
  }, [lectureId]);

  function start() {
    if (!pack) return;
    setDeck(buildDeck(pack));
    setIndex(0);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setRight(0);
    setMisses([]);
    setFeedback(null);
    setTimeLeft(1);
    setNewBest(false);
    setDragX(0);
    setPhase("playing");
  }

  const finish = useCallback(
    (finalScore: number) => {
      setPhase("done");
      if (finalScore > best) {
        if (best > 0 || finalScore > 0) setNewBest(true);
        setBest(finalScore);
        write(bestKey(lectureId), String(finalScore));
        setConfetti((n) => n + 1);
      }
    },
    [best, lectureId],
  );

  /** Answer the current card: true = fact, false = myth, null = ran out of time. */
  const answer = useCallback(
    (choice: boolean | null) => {
      const card = deck[index];
      if (phase !== "playing" || feedback || !card) return;
      const correct = choice === card.isFact;
      const nextCombo = correct ? combo + 1 : 0;
      const points = pointsFor(correct, relaxed ? 0 : timeLeft, nextCombo);
      const total = score + points;
      setScore(total);
      setCombo(nextCombo);
      setBestCombo((b) => Math.max(b, nextCombo));
      if (correct) setRight((n) => n + 1);
      else setMisses((m) => [...m, card]);
      setFeedback({ correct, points });
      setDragX(0);
      if (sound) earcon(correct ? "caught" : "send");
      setTimeout(() => {
        if (index + 1 >= deck.length) {
          finish(total);
        } else {
          setIndex(index + 1);
          setFeedback(null);
          setTimeLeft(1);
        }
      }, FEEDBACK_MS);
    },
    [deck, index, phase, feedback, combo, relaxed, timeLeft, score, sound, finish],
  );

  // The latest answer() for timers and key handlers registered once per card.
  const answerRef = useRef(answer);
  useEffect(() => {
    answerRef.current = answer;
  }, [answer]);

  // Countdown for the current card.
  useEffect(() => {
    if (phase !== "playing" || feedback || relaxed) return;
    const began = performance.now();
    const timer = setInterval(() => {
      const left = 1 - (performance.now() - began) / (SECONDS_PER_CARD * 1000);
      if (left <= 0) {
        clearInterval(timer);
        setTimeLeft(0);
        answerRef.current(null);
      } else setTimeLeft(left);
    }, 100);
    return () => clearInterval(timer);
  }, [phase, feedback, relaxed, index]);

  // Arrow keys (or M / F) answer while playing.
  useEffect(() => {
    if (phase !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "m") answerRef.current(false);
      if (e.key === "ArrowRight" || e.key.toLowerCase() === "f") answerRef.current(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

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

  const tooSmall = buildDeck(pack).length < 4;

  if (phase === "intro") {
    return (
      <main className="page flex max-w-xl flex-col gap-5">
        <div>
          <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">Lightning round</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Myth or Fact?</h1>
          <p className="mt-1 text-zinc-600">{pack.title}</p>
        </div>
        <ul className="card space-y-2 p-5 text-sm">
          <li>🃏 Ten statements from this lecture. Some are true, some are the myths Clueless likes to say.</li>
          <li>👉 Fact: tap ✓, swipe right or press →. Myth: tap ✗, swipe left or press ←.</li>
          <li>⚡ Answer fast for bonus points. Three right in a row doubles them, five triples them.</li>
        </ul>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={relaxed}
              onChange={(e) => {
                setRelaxed(e.target.checked);
                write(RELAXED_KEY, e.target.checked ? "1" : "0");
              }}
            />
            Relaxed mode (no timer)
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                write(SOUND_KEY, e.target.checked ? "1" : "0");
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
        {tooSmall ? (
          <p className="text-zinc-600">This lecture doesn&apos;t have enough statements for a round yet.</p>
        ) : (
          <button type="button" onClick={start} className="btn btn-primary min-h-12 self-start px-8 text-lg">
            Start
          </button>
        )}
      </main>
    );
  }

  if (phase === "done") {
    return (
      <main className="page flex max-w-xl flex-col gap-5">
        <Confetti burst={confetti} />
        <div className="card p-6 text-center">
          <p className="text-sm font-semibold tracking-wide text-zinc-500 uppercase">
            {newBest ? "🏆 New best!" : "Round over"}
          </p>
          <p className="mt-1 text-6xl font-extrabold tabular-nums">{score}</p>
          <p className="mt-2 text-zinc-600">
            {right} of {deck.length} right · best combo {bestCombo}
            {!newBest && best > 0 && ` · your best ${best}`}
          </p>
        </div>
        {misses.length > 0 ? (
          <section aria-labelledby="misses-heading" className="space-y-3">
            <h2 id="misses-heading" className="text-lg font-bold">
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
        ) : (
          <p className="text-center font-semibold text-tick">A perfect round. Clueless can&apos;t fool you.</p>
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

  const card = deck[index];
  const mult = multiplier(combo);
  const tilt = Math.max(-1, Math.min(1, dragX / SWIPE_PX));
  const border = feedback
    ? feedback.correct
      ? "ring-4 ring-tick"
      : "ring-4 ring-pen"
    : tilt > 0.3
      ? "ring-2 ring-tick/60"
      : tilt < -0.3
        ? "ring-2 ring-pen/60"
        : "";
  return (
    <main className="page flex max-w-xl flex-col gap-4">
      <div className="flex items-center justify-between text-sm font-semibold">
        <span className="text-zinc-500 tabular-nums">
          Card {index + 1} of {deck.length}
        </span>
        <span className="flex items-center gap-3">
          {mult > 1 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-700">🔥 ×{mult}</span>}
          <span className="text-lg tabular-nums">{score}</span>
        </span>
      </div>
      {!relaxed && (
        <div
          className="h-2 overflow-hidden rounded-full bg-zinc-200"
          role="progressbar"
          aria-label="Time left"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(timeLeft * 100)}
        >
          <div
            className={`h-full ${timeLeft < 0.3 ? "bg-pen" : "bg-tick"}`}
            style={{ width: `${Math.max(0, timeLeft) * 100}%` }}
          />
        </div>
      )}
      <div
        className={`card relative flex min-h-56 touch-pan-y flex-col justify-center gap-3 p-6 select-none ${border} ${dragFrom === null ? "transition-transform duration-200" : ""}`}
        style={{ transform: `translateX(${dragX}px) rotate(${tilt * 6}deg)` }}
        onPointerDown={(e) => {
          if (feedback) return;
          setDragFrom(e.clientX);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragFrom !== null) setDragX(e.clientX - dragFrom);
        }}
        onPointerUp={() => {
          const dx = dragX;
          setDragFrom(null);
          if (Math.abs(dx) >= SWIPE_PX) answer(dx > 0);
          else setDragX(0);
        }}
        onPointerCancel={() => {
          setDragFrom(null);
          setDragX(0);
        }}
      >
        <p className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{card.conceptName}</p>
        <p className="font-serif text-2xl leading-snug">{card.text}</p>
        {feedback && (
          <p className={`text-lg font-bold ${feedback.correct ? "text-tick" : "text-pen"}`}>
            {feedback.correct
              ? `✓ Right! +${feedback.points}`
              : `✗ That's a ${card.isFact ? "fact" : "myth"}${timeLeft <= 0 ? " (out of time)" : ""}`}
          </p>
        )}
      </div>
      <p aria-live="assertive" className="sr-only">
        {feedback
          ? feedback.correct
            ? `Right, plus ${feedback.points} points`
            : `Wrong, that's a ${card.isFact ? "fact" : "myth"}`
          : ""}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={Boolean(feedback)}
          onClick={() => answer(false)}
          className="btn min-h-14 border-2 border-pen bg-white text-lg font-bold text-pen hover:bg-pen/10"
        >
          ✗ Myth
        </button>
        <button
          type="button"
          disabled={Boolean(feedback)}
          onClick={() => answer(true)}
          className="btn min-h-14 border-2 border-tick bg-white text-lg font-bold text-tick hover:bg-tick/10"
        >
          ✓ Fact
        </button>
      </div>
      <p className="text-center text-xs text-zinc-500">Swipe the card, or use ← and →</p>
    </main>
  );
}
