"use client";

// Short sounds for pocket mode, so a student who isn't looking at the screen knows what's
// happening.

import { useEffect } from "react";
import { unlockAudio } from "./api";

let ctx: AudioContext | null = null;

/** Call from a tap/click: browsers only let audio start from a user gesture. */
export function primeAudio() {
  unlockAudio(); // Clueless's replies, which play later without a tap
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    /* ignore */
  }
}

/** Plays a cue: listening, sent, caught a mistake, or done. */
export function earcon(kind: "listen" | "send" | "caught" | "done") {
  try {
    ctx ??= new AudioContext();
    const notes = { listen: [660, 880], send: [880, 660], caught: [660, 880, 1100], done: [523, 659, 784, 1046] }[kind];
    notes.forEach((freq, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      const t = ctx!.currentTime + i * 0.09;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  } catch {
    /* audio unavailable: cues are a nice-to-have */
  }
  navigator.vibrate?.(kind === "listen" ? 40 : kind === "send" ? [20, 40, 20] : 0);
}

/** Hold a screen wake lock while `active`, re-acquiring it when the tab becomes visible again. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) void l.release();
        else lock = l;
      } catch {
        /* denied, e.g. low battery */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [active]);
}

/** Spoken commands that pocket mode handles itself instead of sending to Clueless. */
export function isRepeatCommand(text: string): boolean {
  return /^(say (that|it) again|repeat( that)?|what( was that)?|pardon|sorry)\??$/i.test(text.trim());
}

/** Recognize a standalone tutor request, allowing punctuation added by transcription. */
export function isTutorHelpCommand(text: string): boolean {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();
  return /^(?:please )?(?:(?:can|could|would) you )?help me understand? this idea(?: please)?$/.test(words);
}
