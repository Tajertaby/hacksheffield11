"use client";

// The upload form. The upload itself lives in upload-store, so it keeps going if the student
// changes page.

/** Manage lecture file selection, upload progress and the resulting study pack. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatTime } from "@/shared/contract";
import { MOCK } from "@/lib/client/api";
import { cancelUpload, clearUpload, startUpload, useUpload } from "@/lib/client/upload-store";
import { useOnline } from "@/lib/client/useOnline";
import SavedLectures from "@/components/offline/SavedLectures";

const AUDIO_ACCEPT = "audio/*,video/mp4,.mp3,.m4a,.wav,.webm,.ogg";
const SLIDES_ACCEPT = ".pdf,application/pdf";
const MAX_MB = 19;

// Messages cycled while the server works, so a long ingest doesn't look frozen.
const PROCESSING_STEPS = [
  "Reading your lecture material…",
  "Finding the key concepts…",
  "Thinking up common misconceptions…",
  "Teaching Clueless what to ask…",
];

function FilePicker({
  id,
  label,
  hint,
  accept,
  file,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint: string;
  accept: string;
  disabled: boolean;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const [drag, setDrag] = useState(false);
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (!disabled && e.dataTransfer.files.length) onChange(e.dataTransfer.files[0]);
        }}
        className={`group flex min-h-40 flex-col items-start justify-between gap-4 rounded-xl border border-dashed p-5 transition-colors focus-within:ring-2 focus-within:ring-ink ${disabled ? "cursor-default" : "cursor-pointer hover:border-ink"} ${drag || file ? "border-violet-500 bg-violet-50" : "border-zinc-400 bg-paper/50"}`}
      >
        <span className="flex items-center gap-3 font-bold text-ink">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-rule bg-white text-ink"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
            >
              {id === "slides" ? (
                <>
                  <rect x="3" y="4" width="18" height="12" rx="2" />
                  <path d="M12 16v4m-4 1 4-2 4 2M7 9h4" />
                </>
              ) : (
                <path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4" />
              )}
            </svg>
          </span>
          {label}
        </span>
        <span className="block max-w-full min-w-0 text-sm">
          {file ? (
            <>
              <span className="block font-semibold [overflow-wrap:anywhere]">{file.name}</span>
              <span className="text-zinc-600">{(file.size / 1024 / 1024).toFixed(1)} MB · Click to replace</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-ink underline decoration-rule underline-offset-4">Choose a file</span>{" "}
              or drag it here
              <span className="mt-1 block text-xs text-zinc-600">{hint}</span>
            </>
          )}
        </span>
        <input
          id={id}
          type="file"
          aria-label={label}
          disabled={disabled}
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            onChange(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </label>
      {file && (
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={disabled}
          aria-label={`Remove ${label.toLowerCase()}`}
          className="min-h-11 text-sm text-zinc-600 underline"
        >
          Remove
        </button>
      )}
    </div>
  );
}

/** Present the active upload and let the student continue into practice when ready. */
/** Pick files, start the upload, and show progress, the result or a Cancel button. */
export default function UploadForm() {
  const [title, setTitle] = useState("");
  const [keepRecording, setKeepRecording] = useState(false);
  const [audio, setAudio] = useState<File | null>(null);
  const [slides, setSlides] = useState<File | null>(null);
  // The upload itself lives in a store outside this page, so it keeps going if the student
  // browses elsewhere and is still here when they come back.
  const upload = useUpload();
  const { phase, progress, pack } = upload;
  const [formError, setFormError] = useState<string | null>(null);
  const error = formError ?? upload.error;
  const [step, setStep] = useState(0);
  const statusRef = useRef<HTMLDivElement>(null);
  const online = useOnline();

  useEffect(() => {
    if (phase !== "processing" || !upload.processingSince) return;
    const since = upload.processingSince;
    const tick = () => setStep(Math.min(Math.floor((Date.now() - since) / 4000), PROCESSING_STEPS.length - 1));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [phase, upload.processingSince]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const source = audio ?? slides;
    if (!source) return setFormError("Add lecture slides or a recording.");
    if ((audio?.size ?? 0) + (slides?.size ?? 0) > MAX_MB * 1024 * 1024)
      return setFormError(`Upload up to ${MAX_MB} MB in total.`);
    setStep(0);
    statusRef.current?.focus();
    void startUpload({
      title: title.trim() || source.name.replace(/\.[^.]+$/, ""),
      audio,
      slides,
      keepRecording,
    });
  }

  const busy = phase === "uploading" || phase === "processing";

  if (phase === "done" && pack) {
    return (
      <div className="flex flex-col gap-5 rounded-2xl border border-rule bg-white p-5 shadow-sm sm:p-7">
        <div
          className="rounded-xl bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
          role="status"
        >
          <p className="font-semibold">Study pack ready: {pack.title}</p>
          <p className="text-sm">
            {pack.concepts.length} concepts{pack.durationSec > 0 && ` from ${formatTime(pack.durationSec)} of lecture`}.
            Saved on this device for offline use.
          </p>
        </div>
        <ol className="flex flex-col gap-2">
          {pack.concepts.map((c, i) => (
            <li key={c.id} className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <p className="font-medium">
                {i + 1}. {c.name}
                {pack.durationSec > 0 && (
                  <span className="ml-2 text-sm text-zinc-500 tabular-nums">
                    {formatTime(c.tStart)}–{formatTime(c.tEnd)}
                  </span>
                )}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{c.summary}</p>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-3">
          <Link href={`/teach/${encodeURIComponent(pack.lectureId)}`} className="btn btn-primary">
            Start teaching Clueless
          </Link>
          <button
            onClick={() => {
              clearUpload();
              setAudio(null);
              setKeepRecording(false);
              setSlides(null);
              setTitle("");
            }}
            className="btn btn-secondary"
          >
            Upload another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={submit}
        className="flex flex-col gap-5 rounded-2xl border border-rule bg-white p-5 shadow-sm sm:gap-6 sm:p-7"
        aria-busy={busy}
      >
        {!online && (
          <p className="rounded-lg bg-zinc-100 p-3 text-sm dark:bg-zinc-900">
            You&apos;re offline. Uploading needs a connection, but your saved lectures below still work.
          </p>
        )}
        <div>
          <label htmlFor="title" className="mb-1 block text-sm font-medium">
            Lecture title <span className="ml-1 font-normal text-zinc-600">(optional)</span>
          </label>
          <input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="e.g. Week 5 – Data structures"
            disabled={busy}
            className="input w-full"
          />
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-1 text-lg font-bold">Lecture material</legend>
          <p className="mb-4 text-sm text-zinc-600">Add at least one file. The combined limit is {MAX_MB} MB.</p>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <FilePicker
              id="slides"
              label="Lecture slides"
              hint="PDF · Export PowerPoint slides as PDF first."
              disabled={busy}
              accept={SLIDES_ACCEPT}
              file={slides}
              onChange={setSlides}
            />
            <FilePicker
              id="audio"
              label="Lecture recording"
              hint="MP3, M4A, WAV, MP4, WebM or Ogg"
              disabled={busy}
              accept={AUDIO_ACCEPT}
              file={audio}
              onChange={setAudio}
            />
          </div>
        </fieldset>
        {audio && !MOCK && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              disabled={busy}
              checked={keepRecording}
              onChange={(e) => setKeepRecording(e.target.checked)}
            />
            Save this recording on this device for replay from my gap report
          </label>
        )}

        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="outline-none empty:hidden">
          {busy && upload.title && <p className="mb-2 text-sm font-semibold">Building &ldquo;{upload.title}&rdquo;</p>}
          {phase === "uploading" && (
            <div>
              <p className="mb-1 text-sm">Uploading… {Math.round(progress * 100)}%</p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className="h-full bg-ink transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}
          {phase === "processing" && (
            <div className="flex items-center gap-3 text-sm">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-ink" aria-hidden />
              <span>{PROCESSING_STEPS[step]} This can take a minute or two.</span>
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        {busy ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-zinc-600">
              You can keep using Clueless while this builds: it carries on in the background.
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Cancel this upload? You'll need to start it again.")) cancelUpload();
              }}
              className="btn btn-secondary"
            >
              Cancel upload
            </button>
          </div>
        ) : (
          <div className="flex justify-end border-t border-rule pt-5">
            <button
              type="submit"
              disabled={(!audio && !slides) || !online}
              className="btn btn-primary w-full sm:w-auto"
            >
              Build my study pack
            </button>
          </div>
        )}
        {MOCK && <p className="text-center text-xs text-amber-700">Mock mode: any upload returns the demo pack.</p>}
      </form>

      <div>
        <h2 className="mb-3 text-xl font-bold tracking-tight">Saved lectures</h2>
        <SavedLectures refreshKey={pack} />
      </div>
    </div>
  );
}
