"use client";
// Anonymous per-browser user id plus a localStorage cache of study packs (for offline use).
import type { StudyPack } from "@/shared/contract";

export function getUserId(): string {
  const key = "clueless:userId";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export function cachePack(pack: StudyPack) {
  try {
    localStorage.setItem(`clueless:pack:${pack.lectureId}`, JSON.stringify(pack));
  } catch {
    /* storage full or disabled: not fatal */
  }
}

export function getCachedPack(lectureId: string): StudyPack | null {
  try {
    const raw = localStorage.getItem(`clueless:pack:${lectureId}`);
    return raw ? (JSON.parse(raw) as StudyPack) : null;
  } catch {
    return null;
  }
}
