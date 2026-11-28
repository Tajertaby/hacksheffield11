"use client";

import { useEffect, useRef, useState } from "react";
import { stopSpeaking } from "@/lib/client/api";

export default function RecordedAnswer({ onText }: { onText: (text: string) => void }) {
  const [phase, setPhase] = useState<"idle" | "opening" | "recording" | "transcribing">("idle");
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function record() {
    if (active.current) return;
    stopSpeaking(); // answering cuts Clueless off, and the mic shouldn't record its voice
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setPhase("opening");
    let stream: MediaStream | undefined;
    try {
      const mimeType = ["audio/mp4", "audio/webm", "audio/ogg"].find((type) =>
        window.MediaRecorder?.isTypeSupported(type),
      );
      if (!mimeType || !navigator.mediaDevices)
        throw new Error("This browser cannot record audio. Type your answer instead.");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      controller.signal.throwIfAborted();
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
      recorder.current = rec;
      const chunks: Blob[] = [];
      const blob = await new Promise<Blob>((resolve, reject) => {
        const stop = () => {
          if (rec.state === "recording") rec.stop();
        };
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onerror = () => reject(new Error("Recording failed. Check your microphone and try again."));
        rec.start();
        setSecondsElapsed(0);
        setPhase("recording");
        const timer = setTimeout(stop, 120000);
        const timerDisplay = setInterval(() => setSecondsElapsed((seconds) => Math.min(120, seconds + 1)), 1000);
        controller.signal.addEventListener("abort", stop, { once: true });
        rec.onstop = () => {
          clearTimeout(timer);
          clearInterval(timerDisplay);
          controller.signal.removeEventListener("abort", stop);
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });
      stream.getTracks().forEach((track) => track.stop());
      controller.signal.throwIfAborted();
      setPhase("transcribing");
      const res = await fetch("/api/transcribe", { method: "POST", body: blob, signal: controller.signal });
      if (!res.ok) throw new Error(await res.text());
      const { text } = await res.json();
      if (!controller.signal.aborted) onText(text);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Couldn’t record your answer.");
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      active.current = null;
      recorder.current = null;
      if (!controller.signal.aborted) setPhase("idle");
    }
  }

  return (
    <>
      <button
        type="button"
        className="rounded-lg border px-4 py-2"
        disabled={phase === "opening" || phase === "transcribing"}
        onClick={() => (phase === "recording" ? recorder.current?.stop() : void record())}
      >
        {phase === "opening"
          ? "Opening microphone…"
          : phase === "recording"
            ? "Stop and transcribe"
            : phase === "transcribing"
              ? "Transcribing…"
              : "Record with Gemini"}
      </button>
      {phase === "recording" && (
        <p role="timer" className="text-center text-sm font-semibold tabular-nums">
          Recording: {Math.floor(secondsElapsed / 60)}:{String(secondsElapsed % 60).padStart(2, "0")}
        </p>
      )}
      <p className="text-center text-xs">
        Record up to two minutes. Gemini transcribes the audio so you can review your answer before sending.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </>
  );
}
