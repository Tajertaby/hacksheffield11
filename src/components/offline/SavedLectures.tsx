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
      <h2 id="saved-heading" className="sr-only">
        Saved on this device
      </h2>
      <ul className="border-t-2 border-ink">
        {items.map((p) => (
          <li key={p.lectureId} className="border-b border-rule">
            <Link
              href={`/teach/${encodeURIComponent(p.lectureId)}`}
              className="group flex items-baseline justify-between gap-4 py-4"
            >
              <span className="font-bold text-ink group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
                {p.title}
              </span>
              <span className="shrink-0 text-sm text-zinc-500">
                {p.concepts.length} ideas{p.lectureId === DEMO_LECTURE_ID ? ", sample lecture" : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
