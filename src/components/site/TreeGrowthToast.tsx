"use client";

// A small pop-up for progress worth celebrating: your tree grew, or you kept your daily streak going.
// The tree is checked after a teaching session and on page load (points may come from another
// device); the streak only after a session, the moment it changes. It can also say it out loud in
// Clueless's voice, which helps in pocket mode with the screen off. Signed-in learners only, since
// only their practice is saved.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/client/account";
import { speak } from "@/lib/client/api";
import { growthMessage, PRACTICE_DONE_EVENT } from "@/lib/client/tree";
import { dayOf } from "@/lib/streak";

// Separate from the tree's own "last seen" value, so the tree still animates when you open it.
const NOTIFIED_KEY = "clueless:tree-notified";
const STREAK_KEY = "clueless:streak-notified"; // the last day a streak was announced
const VOICE_KEY = "clueless:tree-voice";
const SHOW_MS = 10000;

interface Line {
  icon: string;
  text: string;
  spoken: string;
}

const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* only for this visit */
    }
  },
};

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null; // offline: try again next time
  }
}

/** New tree growth since the last announcement on this device, or null. */
async function treeLine(onLeaderboards: boolean): Promise<Line | null> {
  const data = await getJson<{ leaderboard: { self: boolean; points: number }[] }>("/api/friends");
  if (!data) return null;
  const points = data.leaderboard.find((r) => r.self)?.points ?? 0;
  const stored = store.get(NOTIFIED_KEY);
  store.set(NOTIFIED_KEY, String(points));
  // First time on this device: remember the points without announcing all of them.
  // On the leaderboards page the tree already shows what's new.
  if (stored === null || onLeaderboards) return null;
  const message = growthMessage(Number(stored) || 0, points);
  return message && { icon: "🌳", ...message };
}

/** The streak, the first time today's practice counts towards it. */
async function streakLine(): Promise<Line | null> {
  const data = await getJson<{ streak: number; today: boolean }>("/api/streak");
  const today = dayOf(new Date());
  if (!data?.today || store.get(STREAK_KEY) === today) return null;
  store.set(STREAK_KEY, today);
  window.dispatchEvent(new Event("clueless:streak-changed"));
  return data.streak <= 1
    ? {
        icon: "🔥",
        text: "Streak started! Teach again tomorrow to keep it going.",
        spoken: "You started a streak. Come back tomorrow!",
      }
    : {
        icon: "🔥",
        text: `${data.streak}-day streak! See you tomorrow.`,
        spoken: `That's a ${data.streak} day streak!`,
      };
}

/** Mounted once in the layout. Stays hidden until there's something to celebrate. */
export default function TreeGrowthToast() {
  const profile = useAccount();
  const [lines, setLines] = useState<Line[]>([]);
  const [muted, setMuted] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const check = useCallback(async (afterSession: boolean, allowVoice: boolean) => {
    const found = (
      await Promise.all([treeLine(window.location.pathname === "/leaderboards"), afterSession ? streakLine() : null])
    ).filter((l): l is Line => Boolean(l));
    if (!found.length) return;
    setLines(found);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setLines([]), SHOW_MS);
    if (allowVoice && store.get(VOICE_KEY) !== "off") {
      void speak(found.map((l) => l.spoken).join(" ")).catch(() => {});
    }
  }, []);

  // Once per page load for signed-in learners, and whenever the teach page says a session ended.
  const signedIn = Boolean(profile);
  useEffect(() => {
    if (!signedIn) return;
    // check() only sets state after its fetches resolve, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check(false, false);
    const onDone = (e: Event) => void check(true, Boolean((e as CustomEvent<{ speak: boolean }>).detail?.speak));
    window.addEventListener(PRACTICE_DONE_EVENT, onDone);
    return () => window.removeEventListener(PRACTICE_DONE_EVENT, onDone);
  }, [signedIn, check]);

  useEffect(() => {
    // Browser-only setting, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMuted(store.get(VOICE_KEY) === "off");
    return () => clearTimeout(hideTimer.current);
  }, []);

  function toggleVoice() {
    setMuted(!muted);
    store.set(VOICE_KEY, muted ? null : "off");
  }

  const close = () => setLines([]);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:justify-end"
    >
      {lines.length > 0 && (
        <div
          className="card pointer-events-auto flex w-full max-w-sm items-start gap-3 p-4 shadow-lg"
          onMouseEnter={() => clearTimeout(hideTimer.current)}
          onFocus={() => clearTimeout(hideTimer.current)}
        >
          <div className="flex-1 space-y-2 text-sm">
            {lines.map((l) => (
              <p key={l.icon} className="flex items-start gap-3 font-semibold">
                <span aria-hidden className="text-2xl leading-none">
                  {l.icon}
                </span>
                {l.text}
              </p>
            ))}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 ps-9">
              <Link href="/leaderboards" className="font-semibold underline" onClick={close}>
                See your tree
              </Link>
              <button type="button" className="text-zinc-600 underline" onClick={toggleVoice}>
                {muted ? "Turn voice on" : "Mute voice"}
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            className="-m-1 flex h-8 w-8 items-center justify-center rounded-full text-lg text-zinc-500 hover:bg-zinc-100"
            onClick={close}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
