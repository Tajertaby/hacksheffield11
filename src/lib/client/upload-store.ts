"use client";

// The upload in progress, kept outside any page so it carries on while the student browses. Only
// Cancel (or closing the tab, which warns first) stops it.

import { useSyncExternalStore } from "react";
import type { StudyPack } from "@/shared/contract";
import { MOCK, uploadLecture } from "./api";
import { cachePack } from "./identity";
import { saveRecording } from "./recording-cache";
import { saveSlides } from "./slides-cache";

/**
 * The one lecture upload in progress, kept outside any page so it carries on while the student
 * moves around the app. Only "Cancel upload" on the upload page (or closing the tab) stops it.
 */
export type UploadPhase = "idle" | "uploading" | "processing" | "done" | "error";
/** Everything the pages need to show an upload's progress. */
export interface UploadState {
  phase: UploadPhase;
  title: string;
  progress: number; // 0..1 of the file transfer
  processingSince: number | null; // when the server started building the pack
  error: string | null;
  pack: StudyPack | null;
}

const idle: UploadState = { phase: "idle", title: "", progress: 0, processingSince: null, error: null, pack: null };
let state: UploadState = idle;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<UploadState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

/** True while the file is sending or the server is building the pack. */
export const isUploading = (s: UploadState = state) => s.phase === "uploading" || s.phase === "processing";

// Closing or reloading the tab would kill the request, so the browser asks first.
function guardUnload(on: boolean) {
  if (typeof window === "undefined") return;
  if (on) window.addEventListener("beforeunload", warn);
  else window.removeEventListener("beforeunload", warn);
}
function warn(e: BeforeUnloadEvent) {
  e.preventDefault();
}

/** Starts building a study pack; does nothing if one is already running. */
export async function startUpload(input: {
  title: string;
  audio: File | null;
  slides: File | null;
  keepRecording: boolean;
}) {
  if (isUploading()) return;
  const form = new FormData();
  form.set("title", input.title);
  if (input.audio) form.set("audio", input.audio);
  if (input.slides) form.set("slides", input.slides);
  controller = new AbortController();
  const { signal } = controller;
  set({ ...idle, phase: "uploading", title: input.title });
  guardUnload(true);
  try {
    const pack = await uploadLecture(
      form,
      (p) => {
        if (signal.aborted) return;
        set({ progress: p });
        if (p >= 1 && state.phase === "uploading") set({ phase: "processing", processingSince: Date.now() });
      },
      signal,
    );
    if (signal.aborted) return;
    cachePack(pack);
    if (input.slides && !MOCK) {
      // Storage may be full: the study pack still works without the original PDF.
      await saveSlides(pack.lectureId, input.slides).catch(() => {});
    }
    if (input.audio && input.keepRecording && !MOCK) {
      // Storage may be full: the timestamped transcript remains for review.
      await saveRecording(pack.lectureId, input.audio).catch(() => {});
    }
    set({ phase: "done", pack });
  } catch (err) {
    if (signal.aborted) return; // cancelled on purpose: already reset
    set({ phase: "error", error: err instanceof Error ? err.message : "Something went wrong." });
  } finally {
    if (controller?.signal === signal) controller = null;
    guardUnload(false);
  }
}

/** Stop the upload (the student chose to leave it). */
export function cancelUpload() {
  controller?.abort();
  controller = null;
  guardUnload(false);
  set(idle);
}

/** Start over after a finished or failed upload. */
export function clearUpload() {
  if (!isUploading()) set(idle);
}

/** The current upload, for any component that wants to show it. */
export function useUpload(): UploadState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => idle,
  );
}
