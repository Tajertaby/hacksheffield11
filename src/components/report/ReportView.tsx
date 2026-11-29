"use client";

// The gap report: overall score, mistakes caught, the concept map, and what to rewatch for each
// idea.

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatTime, type GapReport, type StudyPack } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { getProgress, getReport, getStudyPack, MOCK } from "@/lib/client/api";
import type { Progress } from "@/lib/db/progress";
import { isLocalSession, localReport, localSessionLectureId } from "@/lib/client/local-engine";
import { readRecording } from "@/lib/client/recording-cache";
import { getCachedPack } from "@/lib/client/identity";
import ExplainCard from "./ExplainCard";
import ConceptMap from "./ConceptMap";
import ConfidenceReveal from "./ConfidenceReveal";
import LectureChapters from "./LectureChapters";
import ProgressChart from "./ProgressChart";
import ShareResult from "./ShareResult";
import { STATUS_STYLE } from "./status";

const reportKey = (id: string) => `clueless:report:${id}`;

/**
 * Loads the report, falling back to the copy saved on the device when offline or when the server is
 * down.
 */
export default function ReportView({ sessionId }: { sessionId: string }) {
  const [report, setReport] = useState<GapReport | null>(null);
  const [pack, setPack] = useState<StudyPack | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [source, setSource] = useState<"server" | "cache" | "local">("server");
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let r: GapReport | null = null;
      let p: StudyPack | null = null;
      const packFor = (id: string) => getCachedPack(id) ?? (id === demoPack.lectureId ? demoPack : null);

      const localLecture = !MOCK && isLocalSession(sessionId) ? localSessionLectureId(sessionId) : null;
      if (localLecture) {
        // Session ran on this device (offline): build the report locally.
        p = packFor(localLecture);
        if (p) {
          r = localReport(p, sessionId);
          setSource("local");
        }
      } else {
        try {
          r = await getReport(sessionId);
          try {
            if (!sessionId.startsWith("acct-")) sessionStorage.setItem(reportKey(sessionId), JSON.stringify(r));
          } catch {
            /* live report is still available */
          }
          void getProgress(sessionId).then((p) => !cancelled && setProgress(p));
        } catch {
          try {
            const cached = !sessionId.startsWith("acct-") && sessionStorage.getItem(reportKey(sessionId));
            if (cached) {
              r = JSON.parse(cached) as GapReport;
              setSource("cache");
            }
          } catch {
            /* no readable cached report */
          }
        }
      }
      if (cancelled) return;
      if (!r) return setState("error");
      p ??= packFor(r.lectureId) ?? (await getStudyPack(r.lectureId).catch(() => null));
      if (cancelled) return;
      setReport(r);
      setPack(p);
      setState("ok");
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const lectureId = report?.lectureId;
  useEffect(() => {
    if (!lectureId) return;
    let active = true;
    let url: string | null = null;
    void readRecording(lectureId)
      .then((blob) => {
        if (!active) return;
        url = blob ? URL.createObjectURL(blob) : null;
        setRecordingUrl(url);
      })
      .catch(() => {
        if (active) setRecordingUrl(null);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [lectureId]);

  function select(conceptId: string) {
    setOpen(conceptId);
    document.getElementById(`concept-${conceptId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (state === "loading") return <p className="p-8 text-center text-zinc-500">Building your gap report…</p>;
  if (state === "error" || !report) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4">We couldn&apos;t load this report.</p>
        <Link href="/" className="underline">
          Back home
        </Link>
      </div>
    );
  }

  const overall = report.concepts.length
    ? report.concepts.reduce((s, c) => s + c.mastery, 0) / report.concepts.length
    : 0;
  const weakest = [...report.concepts].sort((a, b) => a.mastery - b.mastery)[0];

  return (
    <main className="page max-w-3xl">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight">{pack?.title ?? "Your session"}</h1>
        {source === "cache" && <p className="mt-1 text-sm text-zinc-500">Offline: showing your saved report.</p>}
        {source === "local" && (
          <p className="mt-2 rounded-lg bg-zinc-100 p-3 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            📴 You taught this one offline, so it was graded on your device with a simpler keyword check. Teach it again
            online for full grading.
          </p>
        )}
      </header>

      <section className="mb-6 grid grid-cols-2 gap-3" aria-label="Summary">
        <div className="card p-5">
          <p className="text-sm text-zinc-500">Overall understanding</p>
          <p className="text-3xl font-bold">{Math.round(overall * 100)}%</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-zinc-500">Mistakes caught</p>
          <p className="text-3xl font-bold">
            {report.mistakesCaught}
            <span className="text-lg text-zinc-400"> / {report.mistakesPlanted}</span>
          </p>
        </div>
      </section>

      <ConfidenceReveal understanding={overall} caught={report.mistakesCaught} planted={report.mistakesPlanted} />

      {weakest && weakest.status !== "green" && (
        <p className="mb-6 rounded-xl bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
          Review <strong>{weakest.name}</strong>
          {weakest.rewatch.tEnd > 0 && ` at ${formatTime(weakest.rewatch.tStart)}–${formatTime(weakest.rewatch.tEnd)}`},
          then teach Clueless again.
        </p>
      )}

      {progress && progress.days.length >= 2 && <ProgressChart progress={progress} />}

      <LectureChapters lectureId={report.lectureId} />

      <section className="mb-6" aria-label="Concept map">
        <ConceptMap concepts={report.concepts} onSelect={select} />
      </section>

      <section aria-label="Concepts" className="flex flex-col gap-4">
        {report.concepts.map((c) => {
          const s = STATUS_STYLE[c.status];
          const concept = pack?.concepts.find((item) => item.id === c.conceptId);
          const segments = (pack?.transcript ?? []).filter((t) => t.end > c.rewatch.tStart && t.start < c.rewatch.tEnd);
          const isOpen = open === c.conceptId;
          return (
            <article key={c.conceptId} id={`concept-${c.conceptId}`} className="card scroll-mt-4 p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{c.name}</h2>
                <span
                  className={`shrink-0 rounded-[0.9rem_0.2rem_0.9rem_0.2rem] px-2.5 py-0.5 text-xs font-medium ${s.pill}`}
                >
                  {s.icon} {s.label}
                </span>
              </div>

              <div
                className="track-wood mt-3 h-2 w-full overflow-hidden rounded-full"
                role="meter"
                aria-label={`${c.name} mastery`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(c.mastery * 100)}
              >
                <div className={`h-full ${s.bar}`} style={{ width: `${Math.round(c.mastery * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-zinc-500">{Math.round(c.mastery * 100)}% mastery</p>

              {c.gaps.length > 0 ? (
                <div className="mt-3">
                  <p className="text-sm font-medium">What you missed</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-zinc-700 dark:text-zinc-300">
                    {c.gaps.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">You covered everything here.</p>
              )}

              {c.status === "red" && concept && (
                <ExplainCard sessionId={sessionId} concept={concept} onDevice={MOCK || source !== "server"} />
              )}
              {c.rewatch.tEnd > 0 && (
                <button
                  onClick={() => setOpen(isOpen ? null : c.conceptId)}
                  aria-expanded={isOpen}
                  aria-controls={`rewatch-${c.conceptId}`}
                  className="mt-3 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium dark:border-zinc-700"
                >
                  {recordingUrl ? "▶ Replay" : "Read transcript"} {formatTime(c.rewatch.tStart)}–
                  {formatTime(c.rewatch.tEnd)}
                </button>
              )}
              {isOpen && c.rewatch.tEnd > 0 && (
                <div id={`rewatch-${c.conceptId}`} className="mt-3 rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
                  {recordingUrl && (
                    <audio
                      key={c.conceptId}
                      controls
                      preload="metadata"
                      className="mb-2 w-full"
                      src={recordingUrl}
                      aria-label={`Replay ${c.name}`}
                      onLoadedMetadata={(e) => {
                        e.currentTarget.currentTime = c.rewatch.tStart;
                      }}
                      onTimeUpdate={(e) => {
                        const audio = e.currentTarget;
                        if (!audio.paused && audio.currentTime >= c.rewatch.tEnd) {
                          audio.pause();
                          audio.currentTime = c.rewatch.tStart;
                        }
                      }}
                    />
                  )}
                  {segments.length ? (
                    <ul className="flex flex-col gap-2">
                      {segments.map((t) => (
                        <li key={t.start}>
                          <span className="mr-2 text-sm text-zinc-500 tabular-nums">{formatTime(t.start)}</span>
                          {t.text}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-zinc-500">Transcript not available offline.</p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={`/teach/${encodeURIComponent(report.lectureId)}`} className="btn btn-primary">
          Teach it again
        </Link>
        <Link href={`/play/${encodeURIComponent(report.lectureId)}`} className="btn btn-secondary">
          🎮 Myth or Fact
        </Link>
        {pack && (
          <ShareResult
            result={{
              title: pack.title,
              caught: report.mistakesCaught,
              planted: report.mistakesPlanted,
              score: Math.round(overall * 100),
            }}
          />
        )}
        <Link href="/" className="btn btn-secondary">
          Home
        </Link>
      </div>
    </main>
  );
}
