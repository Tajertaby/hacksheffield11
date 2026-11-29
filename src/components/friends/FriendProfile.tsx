"use client";

// A friend's profile: their points, streak and friend count, what they're practising (with a
// red/yellow/green preview of each idea) and a button to practise the same lecture.

import Link from "next/link";
import { useEffect, useState } from "react";
import { STATUS_STYLE } from "@/components/report/status";
import type { FriendProfile as Profile, PreviewConcept } from "@/lib/friends/profile";

type State = { profile: Profile } | { error: string; status: number } | null;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ago(iso: string) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return plural(hours, "hour") + " ago";
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

const UNTOUCHED = { label: "Not tried yet", icon: "○", pill: "bg-zinc-100 text-zinc-600" };

function ConceptPill({ concept }: { concept: PreviewConcept }) {
  const style = concept.status === "untouched" ? UNTOUCHED : STATUS_STYLE[concept.status];
  return (
    <li className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm ${style.pill}`}>
      <span aria-hidden className="font-bold">
        {style.icon}
      </span>
      <span>{concept.name}</span>
      <span className="sr-only">: {style.label}</span>
    </li>
  );
}

/** Loads /api/friends/[username] and shows the profile, or why it can't be shown. */
export default function FriendProfile({ username }: { username: string }) {
  const [state, setState] = useState<State>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/friends/${encodeURIComponent(username)}`, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        setState(
          res.ok
            ? { profile: data }
            : { error: data?.error?.message ?? "Couldn’t load this profile.", status: res.status },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ error: "Couldn’t load this profile.", status: 0 });
      });
    return () => controller.abort();
  }, [username]);

  const back = (
    <Link href="/leaderboards" className="font-semibold underline">
      ← Leaderboards
    </Link>
  );
  if (!state) return <p className="p-8 text-center text-zinc-500">Loading profile…</p>;
  if ("error" in state)
    return (
      <main className="page max-w-xl space-y-4">
        {back}
        <h1 className="text-3xl font-extrabold tracking-tight break-all">{username}</h1>
        <p>{state.error}</p>
        {state.status === 401 && (
          <Link href="/sign-in" className="btn btn-primary min-h-11">
            Sign in
          </Link>
        )}
        {state.status === 403 && <p className="text-zinc-600">Send them a friend request on the Leaderboards page.</p>}
      </main>
    );

  const p = state.profile;
  const since = new Date(p.memberSince).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const stats = [
    { value: p.points, label: "points" },
    { value: p.streak, label: "day streak", icon: "🔥" },
    { value: p.friends, label: p.friends === 1 ? "friend" : "friends" },
  ];
  return (
    <main className="page max-w-3xl space-y-6">
      {back}
      <header className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-moss text-3xl font-extrabold text-ink uppercase"
        >
          {p.username[0]}
        </span>
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight break-all">{p.username}</h1>
          <p className="text-zinc-600">Learning with Clueless since {since}</p>
        </div>
      </header>
      {p.self && (
        <p className="card p-4">This is how your friends see your profile. Only accepted friends can open it.</p>
      )}

      <dl className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="card flex flex-col p-4 text-center">
            <dt className="text-sm text-zinc-600">{s.label}</dt>
            <dd className="order-first text-3xl font-extrabold tabular-nums">
              {s.icon && s.value > 0 ? `${s.icon} ` : ""}
              {s.value}
            </dd>
          </div>
        ))}
      </dl>

      {p.interests.length > 0 && (
        <section aria-labelledby="interests-title" className="space-y-2">
          <h2 id="interests-title" className="text-xl font-bold">
            Into
          </h2>
          <ul className="flex flex-wrap gap-2">
            {p.interests.map((i) => (
              <li key={i} className="rounded-full bg-moss px-3 py-1 text-sm font-semibold capitalize">
                {i}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="practising-title" className="card space-y-3 p-5 sm:p-6">
        <h2 id="practising-title" className="text-xl font-bold">
          {p.self ? "What you’re practising" : "What they’re practising"}
        </h2>
        {p.practising ? (
          <>
            <div>
              <p className="text-lg font-semibold">{p.practising.title}</p>
              <p className="text-sm text-zinc-600">
                Last practised {ago(p.practising.lastPractised)} · {plural(p.practising.sessions, "session")}
              </p>
            </div>
            {p.practising.concepts.length > 0 && (
              <ul aria-label="Ideas in this lecture" className="flex flex-wrap gap-2">
                {p.practising.concepts.map((c) => (
                  <ConceptPill key={c.name} concept={c} />
                ))}
              </ul>
            )}
            <p className="text-sm text-zinc-600">✓ solid · ~ getting there · ✗ needs work · ○ not tried yet</p>
            {!p.self && (
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/teach/${encodeURIComponent(p.practising.lectureId)}`}
                  className="btn btn-primary min-h-11"
                >
                  Practise this too
                </Link>
                <Link
                  href={`/play/${encodeURIComponent(p.practising.lectureId)}`}
                  className="btn btn-secondary min-h-11"
                >
                  🎮 Play Myth or Fact
                </Link>
              </div>
            )}
          </>
        ) : (
          <p>Nothing yet. {p.self ? "Your" : "Their"} first lecture will show up here.</p>
        )}
      </section>

      {p.recent.length > 1 && (
        <section aria-labelledby="recent-title" className="space-y-2">
          <h2 id="recent-title" className="text-xl font-bold">
            Recent lectures
          </h2>
          <ul className="divide-y divide-rule">
            {p.recent.map((l) => (
              <li key={l.lectureId} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span className="font-semibold">{l.title}</span>
                <span className="text-sm text-zinc-600">
                  {plural(l.sessions, "session")} · {ago(l.lastPractised)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
