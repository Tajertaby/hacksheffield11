"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { StudyPack } from "@/shared/contract";
import { DEMO_LECTURE_ID, demoPack } from "@/shared/fixtures/demo-pack";
import { listCachedPacks } from "@/lib/client/identity";

export default function SavedLectures({ refreshKey }: { refreshKey?: unknown }) {
  const [saved, setSaved] = useState<StudyPack[] | null>(null);

  useEffect(() => {
    // localStorage is only readable after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(listCachedPacks());
  }, [refreshKey]);

  const list = saved ?? [];
  const items = list.some((p) => p.lectureId === DEMO_LECTURE_ID) ? list : [...list, demoPack];

  return (
    <section aria-labelledby="saved-heading">
      <h2 id="saved-heading" className="mb-3 text-sm font-semibold tracking-wide text-zinc-500 uppercase">
        Saved on this device
      </h2>
      <ul className="flex flex-col gap-2">
        {items.map((p) => (
          <li key={p.lectureId}>
            <Link
              href={`/teach/${encodeURIComponent(p.lectureId)}`}
              className="card flex items-center justify-between gap-3 px-4 py-3 transition hover:border-indigo-300 hover:shadow-md dark:hover:border-indigo-700"
            >
              <span className="font-medium">{p.title}</span>
              <span className="text-xs text-zinc-500">
                {p.lectureId === DEMO_LECTURE_ID ? "demo · " : ""}
                {p.concepts.length} concepts
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
