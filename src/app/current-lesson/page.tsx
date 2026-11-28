"use client";

/** Resolve the current lesson on this device, including uploads saved before a current lesson was tracked. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentLesson } from "@/lib/client/identity";

/** Resume the student's own lecture, or show how to create the first one. */
export default function CurrentLessonPage() {
  const router = useRouter();
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const lesson = getCurrentLesson();
    if (lesson) router.replace(`/teach/${encodeURIComponent(lesson.lectureId)}`);
    // Resolve browser storage after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    else setEmpty(true);
  }, [router]);

  return (
    <main className="page max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight">Current lesson</h1>
      {empty ? (
        <>
          <p className="mt-3 text-zinc-600">Upload slides or a recording to start your first lesson on this device.</p>
          <Link href="/upload" className="btn btn-primary mt-5">
            Upload a lecture
          </Link>
        </>
      ) : (
        <p className="mt-3" role="status">
          Opening your lesson…
        </p>
      )}
    </main>
  );
}
