"use client";

// The lecture's automatic chapters from the ML service. Hidden when there are fewer than two.

import { useEffect, useState } from "react";
import { formatTime } from "@/shared/contract";

interface Chapter {
  tStart: number;
  tEnd: number;
  keywords: string[];
}

/** The lecture split into topic chapters by the ML service. Hidden when it isn't running. */
export default function LectureChapters({ lectureId }: { lectureId: string }) {
  const [chapters, setChapters] = useState<Chapter[]>([]);
  useEffect(() => {
    let active = true;
    fetch(`/api/lectures/${encodeURIComponent(lectureId)}/chapters`)
      .then((r) => (r.ok ? r.json() : { chapters: [] }))
      .then((d: { chapters: Chapter[] }) => active && setChapters(d.chapters ?? []))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [lectureId]);
  if (chapters.length < 2) return null;
  return (
    <section aria-labelledby="chapters-heading" className="card mb-6 p-5 sm:p-6">
      <h2 id="chapters-heading" className="text-lg font-extrabold tracking-tight">
        Lecture chapters
      </h2>
      <p className="mt-1 text-sm text-zinc-500">Found automatically from the recording, by where the topic changes.</p>
      <ol className="mt-4 flex flex-col border-t border-rule">
        {chapters.map((c, i) => (
          <li key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-rule py-3">
            <span className="text-sm font-semibold text-zinc-600 tabular-nums">
              {formatTime(c.tStart)}–{formatTime(c.tEnd)}
            </span>
            <span className="text-ink" translate="no">
              {c.keywords.slice(0, 5).join(", ")}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
