"use client";

// "Games" in the header. The games are built from one lecture, so this opens them for your current
// lesson (the one saved on this device), or asks you to upload one first.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentLesson } from "@/lib/client/identity";

/** Sends you to Myth or Fact for your current lesson. */
export default function PlayHome() {
  const router = useRouter();
  const [none, setNone] = useState(false);
  useEffect(() => {
    const lesson = getCurrentLesson();
    if (lesson) router.replace(`/play/${encodeURIComponent(lesson.lectureId)}`);
    // The current lesson lives in localStorage, so it's only known after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setNone(true);
  }, [router]);

  if (!none) return <p className="p-8 text-center text-zinc-500">Finding your lesson…</p>;
  return (
    <main className="page flex max-w-xl flex-col items-start gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Games</h1>
      <p className="text-zinc-600">
        Myth or Fact and Fact Catcher are made from your lecture. Upload one first, then come back to play.
      </p>
      <Link href="/upload" className="btn btn-primary min-h-11">
        Upload a lecture
      </Link>
    </main>
  );
}
