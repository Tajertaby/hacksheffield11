"use client";

// Shows a lecture's slides saved on this device.

import { useEffect, useState } from "react";
import { readSlides } from "@/lib/client/slides-cache";
import CloseSlides from "@/components/teach/CloseSlides";

/** The slides PDF from device storage, or a note when none were saved. */
export default function SlidesPage({ lectureId }: { lectureId: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    void readSlides(lectureId)
      .then((file) => {
        if (!cancelled && file) {
          objectUrl = URL.createObjectURL(file);
          setUrl(objectUrl);
        }
      })
      .catch(() => {
        // Slides may not be saved in this browser.
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [lectureId]);

  return (
    <main className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-5xl flex-col p-4">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h1 className="truncate text-lg font-semibold">Lecture slides</h1>
        <CloseSlides lectureId={lectureId} />
      </div>
      {url ? (
        <iframe
          title="Lecture slides"
          src={url}
          className="min-h-0 flex-1 rounded-lg border border-zinc-200 dark:border-zinc-800"
        />
      ) : (
        <p className="rounded-lg border border-zinc-200 p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          The slides aren&apos;t saved in this browser. Upload the PDF again on this device to view it here.
        </p>
      )}
    </main>
  );
}
