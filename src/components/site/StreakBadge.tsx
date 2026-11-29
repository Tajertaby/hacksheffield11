"use client";

// The 🔥 streak counter in the header: days in a row you've taught Clueless. Hidden for guests and
// when there's no streak. Faded until you've practised today, as a nudge that today still counts.

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/client/account";
import { PRACTICE_DONE_EVENT } from "@/lib/client/tree";

/** Refreshes on page load and when a session ends or the pop-up announces a new streak day. */
export default function StreakBadge() {
  const profile = useAccount();
  const [streak, setStreak] = useState<{ streak: number; today: boolean } | null>(null);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    const load = () =>
      fetch("/api/streak", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => active && s && setStreak(s))
        .catch(() => {});
    void load();
    window.addEventListener(PRACTICE_DONE_EVENT, load);
    window.addEventListener("clueless:streak-changed", load);
    return () => {
      active = false;
      window.removeEventListener(PRACTICE_DONE_EVENT, load);
      window.removeEventListener("clueless:streak-changed", load);
    };
  }, [profile]);

  if (!profile || !streak?.streak) return null;
  const label = streak.today
    ? `${streak.streak}-day streak`
    : `${streak.streak}-day streak. Teach something today to keep it.`;
  return (
    <Link
      href="/progress"
      title={label}
      aria-label={label}
      className={`flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-bold tabular-nums ${streak.today ? "text-orange-600" : "text-zinc-400"}`}
    >
      <span aria-hidden className={streak.today ? "" : "grayscale"}>
        🔥
      </span>
      {streak.streak}
    </Link>
  );
}
