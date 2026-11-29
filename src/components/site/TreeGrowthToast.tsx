"use client";

// A small pop-up when your tree has grown: after a teaching session, or on the next page load when
// points came from another device. It can also say it out loud in Clueless's voice, which helps in
// pocket mode with the screen off. Signed-in learners only, since only they have points.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/client/account";
import { speak } from "@/lib/client/api";
import { growthMessage, TREE_CHECK_EVENT } from "@/lib/client/tree";

// Separate from the tree's own "last seen" value, so the tree still animates when you open it.
const NOTIFIED_KEY = "clueless:tree-notified";
const VOICE_KEY = "clueless:tree-voice";
const SHOW_MS = 10000;

/** Mounted once in the layout. Stays hidden until the points go up. */
export default function TreeGrowthToast() {
  const profile = useAccount();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);
  const [text, setText] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const check = useCallback(async (allowVoice: boolean) => {
    let points: number;
    try {
      const res = await fetch("/api/friends", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { leaderboard: { self: boolean; points: number }[] };
      points = data.leaderboard.find((r) => r.self)?.points ?? 0;
    } catch {
      return; // offline: try again next time
    }
    let before: number | null = null;
    try {
      const stored = localStorage.getItem(NOTIFIED_KEY);
      before = stored === null ? null : Number(stored) || 0;
      localStorage.setItem(NOTIFIED_KEY, String(points));
    } catch {
      return; // without storage every load would look like new growth
    }
    // First time on this device: remember the points without announcing all of them.
    // On the leaderboards page the tree already shows what's new.
    if (before === null || pathRef.current === "/leaderboards") return;
    const message = growthMessage(before, points);
    if (!message) return;
    setText(message.text);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setText(null), SHOW_MS);
    let voiceOff = false;
    try {
      voiceOff = localStorage.getItem(VOICE_KEY) === "off";
    } catch {
      /* default to on */
    }
    if (allowVoice && !voiceOff) void speak(message.spoken).catch(() => {});
  }, []);

  // Once per page load for signed-in learners, and whenever the teach page asks after a session.
  const signedIn = Boolean(profile);
  useEffect(() => {
    if (!signedIn) return;
    // check() only sets state after its fetch resolves, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check(false);
    const onCheck = (e: Event) => void check(Boolean((e as CustomEvent<{ speak: boolean }>).detail?.speak));
    window.addEventListener(TREE_CHECK_EVENT, onCheck);
    return () => window.removeEventListener(TREE_CHECK_EVENT, onCheck);
  }, [signedIn, check]);

  useEffect(() => {
    try {
      // Browser-only setting, read after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMuted(localStorage.getItem(VOICE_KEY) === "off");
    } catch {
      /* default to on */
    }
    return () => clearTimeout(hideTimer.current);
  }, []);

  function toggleVoice() {
    const next = !muted;
    setMuted(next);
    try {
      if (next) localStorage.setItem(VOICE_KEY, "off");
      else localStorage.removeItem(VOICE_KEY);
    } catch {
      /* only for this visit */
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:justify-end"
    >
      {text && (
        <div
          className="card pointer-events-auto flex w-full max-w-sm items-start gap-3 p-4 shadow-lg"
          onMouseEnter={() => clearTimeout(hideTimer.current)}
          onFocus={() => clearTimeout(hideTimer.current)}
        >
          <span aria-hidden className="text-3xl leading-none">
            🌳
          </span>
          <div className="flex-1 text-sm">
            <p className="font-semibold">{text}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/leaderboards" className="font-semibold underline" onClick={() => setText(null)}>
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
            onClick={() => setText(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
