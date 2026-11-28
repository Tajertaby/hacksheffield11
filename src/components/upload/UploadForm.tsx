"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatTime, type StudyPack } from "@/shared/contract";
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";
import { MOCK, uploadLecture } from "@/lib/client/api";
import { cachePack, listCachedPacks } from "@/lib/client/identity";

type Phase = "idle" | "uploading" | "processing" | "done" | "error";

const AUDIO_ACCEPT = "audio/*,video/mp4,.mp3,.m4a,.wav,.webm,.ogg";
const SLIDES_ACCEPT = ".pdf,.pptx,application/pdf";
const MAX_MB = 200;

// Messages cycled while the server works, so a long ingest doesn't look frozen.
const PROCESSING_STEPS = [
  "Transcribing the lecture…",
  "Lining the transcript up with the slides…",
  "Finding the key concepts…",
  "Thinking up common misconceptions…",
  "Teaching Clueless what to ask…",
];

const onlineSubscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

function FilePicker({
  id,
  label,
  hint,
  accept,
  file,
  onChange,
  required,
}: {
  id: string;
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onChange: (f: File | null) => void;
  required?: boolean;
}) {
  const [drag, setDrag] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label} {!required && <span className="font-normal text-zinc-500">(optional)</span>}
      </label>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          onChange(e.dataTransfer.files[0] ?? null);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center text-sm transition focus-within:ring-2 focus-within:ring-blue-500 ${
          drag ? "border-blue-500 bg-blue-50 dark:bg-blue-950" : "border-zinc-300 dark:border-zinc-700"
        }`}
      >
        {file ? (
          <span>
            <span className="font-medium">{file.name}</span>
            <span className="text-zinc-500"> · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
          </span>
        ) : (
          <span className="text-zinc-500">
            Drop a file here or <span className="text-blue-600 underline">browse</span>
            <br />
            <span className="text-xs">{hint}</span>
          </span>
        )}
        <input
          id={id}
          type="file"
          accept={accept}
          required={required}
          className="sr-only"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      </label>
      {file && (
        <button type="button" onClick={() => onChange(null)} className="mt-1 text-xs text-zinc-500 underline">
          Remove
        </button>
      )}
    </div>
  );
}

export default function UploadForm() {
  const [title, setTitle] = useState("");
  const [audio, setAudio] = useState<File | null>(null);
  const [slides, setSlides] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<StudyPack | null>(null);
  const [saved, setSaved] = useState<StudyPack[]>([]);
  const statusRef = useRef<HTMLDivElement>(null);
  const online = useSyncExternalStore(onlineSubscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    // localStorage is only readable after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(listCachedPacks());
  }, [pack]);

  useEffect(() => {
    if (phase !== "processing") return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, PROCESSING_STEPS.length - 1)), 4000);
    return () => clearInterval(t);
  }, [phase]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!audio) return setError("Add the lecture recording first.");
    const tooBig = [audio, slides].find((f) => f && f.size > MAX_MB * 1024 * 1024);
    if (tooBig) return setError(`${tooBig.name} is over ${MAX_MB} MB.`);

    const form = new FormData();
    form.set("title", title.trim() || audio.name.replace(/\.[^.]+$/, ""));
    form.set("audio", audio);
    if (slides) form.set("slides", slides);

    setPhase("uploading");
    setProgress(0);
    setStep(0);
    statusRef.current?.focus();
    try {
      const result = await uploadLecture(form, (p) => {
        setProgress(p);
        if (p >= 1) setPhase("processing");
      });
      cachePack(result);
      setPack(result);
      setPhase("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setPhase("error");
    }
  }

  const busy = phase === "uploading" || phase === "processing";

  if (phase === "done" && pack) {
    return (
      <div className="flex flex-col gap-5">
        <div className="rounded-xl bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" role="status">
          <p className="font-semibold">Study pack ready: {pack.title}</p>
          <p className="text-sm">
            {pack.concepts.length} concepts from {formatTime(pack.durationSec)} of lecture. Saved on this device for offline use.
          </p>
        </div>
        <ol className="flex flex-col gap-2">
          {pack.concepts.map((c, i) => (
            <li key={c.id} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <p className="font-medium">
                {i + 1}. {c.name}
                <span className="ml-2 font-mono text-xs text-zinc-500">
                  {formatTime(c.tStart)}–{formatTime(c.tEnd)}
                </span>
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{c.summary}</p>
            </li>
          ))}
        </ol>
        <div className="flex gap-3">
          <Link
            href={`/teach/${encodeURIComponent(pack.lectureId)}`}
            className="rounded-lg bg-black px-5 py-3 font-medium text-white dark:bg-white dark:text-black"
          >
            Start teaching Clueless
          </Link>
          <button
            onClick={() => {
              setPhase("idle");
              setPack(null);
              setAudio(null);
              setSlides(null);
              setTitle("");
            }}
            className="rounded-lg border px-5 py-3 font-medium"
          >
            Upload another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={submit} className="flex flex-col gap-4" aria-busy={busy}>
        {!online && (
          <p className="rounded-lg bg-zinc-100 p-3 text-sm dark:bg-zinc-900">
            You&apos;re offline. Uploading needs a connection, but your saved lectures below still work.
          </p>
        )}
        <div>
          <label htmlFor="title" className="mb-1 block text-sm font-medium">
            Lecture title
          </label>
          <input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. COM2004 Week 5: Hash Maps"
            disabled={busy}
            className="w-full rounded-lg border border-zinc-300 bg-transparent p-2 dark:border-zinc-700"
          />
        </div>
        <FilePicker
          id="audio"
          label="Lecture recording"
          hint={`MP3, M4A, WAV or MP4 · up to ${MAX_MB} MB`}
          accept={AUDIO_ACCEPT}
          file={audio}
          onChange={setAudio}
          required
        />
        <FilePicker
          id="slides"
          label="Slides"
          hint="PDF or PPTX: helps Clueless get the concepts right"
          accept={SLIDES_ACCEPT}
          file={slides}
          onChange={setSlides}
        />

        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="outline-none">
          {phase === "uploading" && (
            <div>
              <p className="mb-1 text-sm">Uploading… {Math.round(progress * 100)}%</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}
          {phase === "processing" && (
            <div className="flex items-center gap-3 text-sm">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-blue-600" aria-hidden />
              <span>{PROCESSING_STEPS[step]} This can take a minute or two.</span>
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <button
          type="submit"
          disabled={busy || !audio || !online}
          className="rounded-lg bg-black px-5 py-3 font-medium text-white disabled:opacity-40 dark:bg-white dark:text-black"
        >
          {busy ? "Working…" : "Build my study pack"}
        </button>
        {MOCK && <p className="text-center text-xs text-amber-700">Mock mode: any upload returns the demo pack.</p>}
      </form>

      <section aria-labelledby="saved-heading">
        <h2 id="saved-heading" className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Saved on this device
        </h2>
        <ul className="flex flex-col gap-2">
          {saved.map((p) => (
            <li key={p.lectureId}>
              <Link
                href={`/teach/${encodeURIComponent(p.lectureId)}`}
                className="flex items-center justify-between rounded-xl border border-zinc-200 p-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <span className="font-medium">{p.title}</span>
                <span className="text-xs text-zinc-500">{p.concepts.length} concepts</span>
              </Link>
            </li>
          ))}
          {!saved.some((p) => p.lectureId === DEMO_LECTURE_ID) && (
            <li>
              <Link
                href={`/teach/${DEMO_LECTURE_ID}`}
                className="flex items-center justify-between rounded-xl border border-dashed border-zinc-300 p-3 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                <span className="font-medium">How Hash Maps Work</span>
                <span className="text-xs text-zinc-500">demo</span>
              </Link>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
