"use client";

// The browser's anonymous id and the lectures cached on this device. The id lets a signed-out
// student keep their own chats and progress without an account.

/** Browser identity and offline study packs used when resuming practice. */
import { DEMO_LECTURE_ID } from "@/shared/fixtures/demo-pack";
import type { StudyPack } from "@/shared/contract";

const currentKey = "clueless:currentLesson";
let temporaryUserId: string | undefined;

/** Keep guest practice associated with this browser. */
/** This browser's anonymous id, created on first use. */
export function getUserId(): string {
  const key = "clueless:userId";
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
  } catch {
    /* storage can be blocked */
  }
  temporaryUserId ??= crypto.randomUUID();
  try {
    localStorage.setItem(key, temporaryUserId);
  } catch {
    /* keep this session usable */
  }
  return temporaryUserId;
}

/** Save the pack for offline use and remember the last personal lecture. */
/** Saves a study pack on the device so the lecture works offline. */
export function cachePack(pack: StudyPack) {
  try {
    localStorage.setItem(`clueless:pack:${pack.lectureId}`, JSON.stringify(pack));
    if (pack.lectureId !== DEMO_LECTURE_ID) localStorage.setItem(currentKey, pack.lectureId);
  } catch {
    /* storage full or disabled: not fatal */
  }
  cachePagesOffline([`/teach/${encodeURIComponent(pack.lectureId)}`]);
}

/** Ask the service worker to cache pages for offline use (no-op without one). */
export function cachePagesOffline(urls: string[]) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.getRegistration().then((reg) => {
    reg?.active?.postMessage({ type: "cache-pages", urls });
  });
}

/** All study packs saved on this device, newest first. */
export function listCachedPacks(): StudyPack[] {
  const packs: StudyPack[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith("clueless:pack:")) continue;
      const p = JSON.parse(localStorage.getItem(k)!) as StudyPack;
      packs.push(p);
    }
  } catch {
    /* ignore */
  }
  return packs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Read a previously saved lecture when its network request fails. */
/** A study pack saved on this device, or null. */
export function getCachedPack(lectureId: string): StudyPack | null {
  try {
    const raw = localStorage.getItem(`clueless:pack:${lectureId}`);
    return raw ? (JSON.parse(raw) as StudyPack) : null;
  } catch {
    return null;
  }
}

/** Fall back to the newest personal pack if the previous selection was removed or predates tracking. */
export function getCurrentLesson(): StudyPack | null {
  try {
    const id = localStorage.getItem(currentKey);
    if (id && id !== DEMO_LECTURE_ID) {
      const pack = getCachedPack(id);
      if (pack?.lectureId === id) return pack;
    }
  } catch {
    return null;
  }
  return listCachedPacks().find((pack) => pack.lectureId !== DEMO_LECTURE_ID) ?? null;
}
