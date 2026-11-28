"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { DEMO_LECTURE_ID, demoPack } from "@/shared/fixtures/demo-pack";
import { listCachedPacks } from "@/lib/client/identity";
import { removeLectureFromHistory } from "@/lib/client/history";

export default function SavedLectures({ refreshKey }: { refreshKey?: unknown }) {
  const [saved, setSaved] = useState<StudyPack[] | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // localStorage is only readable after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(listCachedPacks());
  }, [refreshKey]);

  async function remove(p: StudyPack) {
    const demo = p.lectureId === DEMO_LECTURE_ID;
    const ok = window.confirm(
      demo
        ? `Clear your practice on "${p.title}"? It will be removed from your progress. The sample lecture stays available.`
        : `Remove "${p.title}" from your history? It will also be removed from your progress.`,
    );
    if (!ok) return;
    setRemoving(p.lectureId);
    setMessage("");
    try {
      await removeLectureFromHistory(p.lectureId);
      setSaved(listCachedPacks());
      setMessage(demo ? `Cleared your practice on "${p.title}".` : `Removed "${p.title}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Couldn't remove it.");
    } finally {
      setRemoving(null);
    }
  }

  const list = saved ?? [];
  const items = list.some((p) => p.lectureId === DEMO_LECTURE_ID) ? list : [...list, demoPack];

  return (
    <section aria-labelledby="saved-heading">
      <h2 id="saved-heading" className="sr-only">
        Saved on this device
      </h2>
      <ul className="border-t-2 border-ink">
        {items.map((p) => (
          <li key={p.lectureId} className="flex items-center gap-2 border-b border-rule">
            {/* On narrow phones the details sit under the title instead of squeezing it. */}
            <Link
              href={`/teach/${encodeURIComponent(p.lectureId)}`}
              className="group flex min-w-0 flex-1 flex-col gap-0.5 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
            >
              <span className="font-bold text-ink group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
                {p.title}
              </span>
              <span className="text-sm text-zinc-500 sm:shrink-0">
                {p.concepts.length} ideas{p.lectureId === DEMO_LECTURE_ID ? ", sample lecture" : ""}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => void remove(p)}
              disabled={removing === p.lectureId}
              aria-label={
                p.lectureId === DEMO_LECTURE_ID
                  ? `Clear your practice on ${p.title}`
                  : `Remove ${p.title} from your history`
              }
              title={p.lectureId === DEMO_LECTURE_ID ? "Clear practice" : "Remove from history"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-pen disabled:opacity-40"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {message && (
        <p role="status" className="mt-3 text-sm text-zinc-600">
          {message}
        </p>
      )}
    </section>
  );
}
