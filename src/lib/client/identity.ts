"use client";
import type { StudyPack } from "@/shared/contract";

let temporaryUserId: string | undefined;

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

export function cachePack(pack: StudyPack) {
  try {
    localStorage.setItem(`clueless:pack:${pack.lectureId}`, JSON.stringify(pack));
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

export function getCachedPack(lectureId: string): StudyPack | null {
  try {
    const raw = localStorage.getItem(`clueless:pack:${lectureId}`);
    return raw ? (JSON.parse(raw) as StudyPack) : null;
  } catch {
    return null;
  }
}
