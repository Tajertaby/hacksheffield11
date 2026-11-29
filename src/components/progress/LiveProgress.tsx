"use client";

// Polls /api/progress every few seconds while the tab is visible, so progress updates as you teach.

/** Display mastery and recent practice for personal lectures. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { masteryStatus } from "@/shared/contract";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";
import { getUserId } from "@/lib/client/identity";
import { removeLectureFromHistory } from "@/lib/client/history";

interface LectureProgress {
  lectureId: string;
  title: string;
  sessions: number;
  lastPractised: string;
  mastery: number;
  concepts: { conceptId: string; name: string; mastery: number }[];
  days: { day: string; mastery: number }[];
  mistakesCaught: number;
  mistakesMissed: number;
  /** From the ML service's knowledge tracing; null when it isn't running. */
  knowledge: { readiness: number; pKnown: Record<string, number>; reviewNext: string[] } | null;
}
interface ProgressData {
  signedIn: boolean;
  checkedAt: string;
  lectures: LectureProgress[];
}

const POLL_MS = 5000;
const STATUS = {
  red: { bar: "bg-pen", label: "Needs work" },
  yellow: { bar: "bg-highlight", label: "Getting there" },
  green: { bar: "bg-tick", label: "Understood" },
} as const;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} seconds ago`;
  const m = Math.round(s / 60);
  if (m < 60) return plural(m, "minute") + " ago";
  const h = Math.round(m / 60);
  if (h < 24) return plural(h, "hour") + " ago";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** Tiny line of daily mastery, oldest to newest. */
function Trend({ days }: { days: LectureProgress["days"] }) {
  if (days.length < 2) return null;
  const w = 120;
  const h = 32;
  const points = days.map((d, i) => `${(i / (days.length - 1)) * w},${h - 2 - d.mastery * (h - 4)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-28" aria-hidden>
      <polyline points={points} fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Refresh learner progress as new practice arrives. */
/** Per-lecture and per-idea scores, plus knowledge tracing when the ML service is running. */
export default function LiveProgress() {
  const [data, setData] = useState<ProgressData | null>(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  async function remove(l: LectureProgress) {
    if (!window.confirm(`Remove "${l.title}" from your history and progress?`)) return;
    setRemoving(l.lectureId);
    try {
      await removeLectureFromHistory(l.lectureId);
      setData((d) => (d ? { ...d, lectures: d.lectures.filter((x) => x.lectureId !== l.lectureId) } : d));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove it.");
    } finally {
      setRemoving(null);
    }
  }
  // Set after mount: reading the clock during prerender is not allowed.
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      clearTimeout(timer);
      try {
        const response = await fetch("/api/progress", {
          headers: { "x-clueless-user": getUserId() },
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message);
        if (active) {
          setData(body);
          setError("");
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Couldn't load your progress.");
      } finally {
        // Only poll while the tab is visible; coming back refreshes straight away.
        if (active && document.visibilityState === "visible") timer = setTimeout(load, POLL_MS);
      }
    }
    const onVisible = () => document.visibilityState === "visible" && void load();
    void load();
    document.addEventListener("visibilitychange", onVisible);
    // The clock is browser-only, so it starts here rather than during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!data && !error) return <p className="text-zinc-500">Loading your progress…</p>;

  const lectures = data?.lectures.filter((lecture) => lecture.lectureId !== DEMO_LECTURE_ID) ?? [];
  const sessions = lectures.reduce((n, l) => n + l.sessions, 0);
  const caught = lectures.reduce((n, l) => n + l.mistakesCaught, 0);
  const planted = caught + lectures.reduce((n, l) => n + l.mistakesMissed, 0);

  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-zinc-500" role="status" aria-live="off">
        {error ? (
          <span className="text-pen">{error} Retrying…</span>
        ) : (
          <>
            <span aria-hidden className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-tick align-middle" />
            Updates live while this page is open. Last checked {data ? ago(data.checkedAt, now) : "never"}.
          </>
        )}
      </p>

      {lectures.length === 0 ? (
        <div className="card flex flex-col gap-3 p-6">
          <p className="text-lg font-bold">No practice yet</p>
          <p className="max-w-[55ch] text-zinc-600">
            Teach a lecture and your progress shows up here while you go: each idea fills in as you explain it, and
            every planted mistake you catch is counted.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/current-lesson" className="btn btn-primary min-h-11">
              Open current lesson
            </Link>
            <Link href="/progress/sample" className="btn btn-secondary min-h-11">
              See a sample learner
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="max-w-[60ch] text-lg text-zinc-700">
            You&apos;ve practised {plural(lectures.length, "lecture")} in {plural(sessions, "session")}
            {planted > 0 && (
              <>
                {" "}
                and caught {caught} of {plural(planted, "planted mistake")}
              </>
            )}
            .{" "}
            {!data?.signedIn && (
              <>
                You&apos;re signed out, so this practice is only kept for a few hours.{" "}
                <Link href="/sign-in" className="font-semibold text-ink underline underline-offset-2">
                  Sign in
                </Link>{" "}
                to save your progress.
              </>
            )}
          </p>
          <ul className="flex flex-col gap-6">
            {lectures.map((l) => {
              const status = STATUS[masteryStatus(l.mastery)];
              return (
                <li key={l.lectureId} className="card p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-xl font-extrabold tracking-tight">{l.title}</h2>
                      <p className="text-sm text-zinc-500">
                        {plural(l.sessions, "session")}, last practised {ago(l.lastPractised, now)}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <Trend days={l.days} />
                      <p className="text-right">
                        <span className="block text-2xl font-extrabold tabular-nums">{pct(l.mastery)}</span>
                        <span className="text-sm text-zinc-600">{status.label}</span>
                      </p>
                    </div>
                  </div>
                  <ul className="mt-5 flex flex-col gap-3 border-t border-rule pt-4">
                    {l.concepts.map((c) => {
                      const s = STATUS[masteryStatus(c.mastery)];
                      return (
                        <li
                          key={c.conceptId}
                          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1"
                        >
                          <span className="truncate">{c.name}</span>
                          <span className="text-sm text-zinc-600 tabular-nums">
                            {pct(c.mastery)} <span className="sr-only">{s.label}</span>
                          </span>
                          {l.knowledge?.pKnown[c.conceptId] !== undefined && (
                            <span className="col-span-2 text-xs text-zinc-500">
                              {pct(l.knowledge.pKnown[c.conceptId])} chance you really know it
                            </span>
                          )}
                          <span className="col-span-2 h-2 overflow-hidden rounded-full bg-zinc-200" aria-hidden>
                            <span
                              className={`block h-full rounded-full transition-[width] duration-700 ${s.bar}`}
                              style={{ width: pct(c.mastery) }}
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {l.knowledge && (
                    <div className="mt-5 rounded-md bg-zinc-50 p-4 text-sm">
                      <p>
                        <strong>Exam readiness: {pct(l.knowledge.readiness)}</strong>
                        <span className="text-zinc-500">
                          {" "}
                          (knowledge tracing over all {plural(l.sessions, "session")}, so one lucky answer doesn&apos;t
                          count as knowing it)
                        </span>
                      </p>
                      {l.knowledge.reviewNext.length > 0 && (
                        <p className="mt-1 text-zinc-600">
                          Review next:{" "}
                          {l.knowledge.reviewNext
                            .map((id) => l.concepts.find((c) => c.conceptId === id)?.name ?? id)
                            .join(", ")}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/teach/${encodeURIComponent(l.lectureId)}`}
                      className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-ink"
                    >
                      Practise {l.title} again
                    </Link>
                    <button
                      type="button"
                      onClick={() => void remove(l)}
                      disabled={removing === l.lectureId}
                      className="btn btn-ghost min-h-11 px-3 text-sm hover:text-pen"
                    >
                      {removing === l.lectureId ? "Removing…" : "Remove from history"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
