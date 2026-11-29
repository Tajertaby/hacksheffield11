"use client";

// Removing a lecture from your history, from any page that lists lectures.

import { getUserId } from "./identity";

/**
 * Remove a lecture from your history: your practice on it is deleted on the server (so it leaves
 * your progress and "Recent practice"), and its saved copy is removed from this device.
 * The built-in demo lecture stays available; only your practice on it is cleared.
 */
export async function removeLectureFromHistory(lectureId: string): Promise<void> {
  const response = await fetch(`/api/progress?lectureId=${encodeURIComponent(lectureId)}`, {
    method: "DELETE",
    headers: { "x-clueless-account": "1", "x-clueless-user": getUserId() },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message: string } } | null;
    throw new Error(body?.error?.message ?? "Couldn't remove it. Try again.");
  }
  try {
    localStorage.removeItem(`clueless:pack:${lectureId}`);
  } catch {
    /* nothing saved on this device */
  }
}
