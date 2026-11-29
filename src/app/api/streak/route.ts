// GET /api/streak → the signed-in learner's daily practice streak. Read from the daily_mastery
// continuous aggregate per lecture, so it's cheap enough for the header to ask on every page load.
// Guests get 0: their practice isn't saved, so a streak would reset every few hours.

import { NextResponse } from "next/server";
import { ownerFor } from "@/lib/auth/limits";
import { getGuestDb } from "@/lib/db";
import { PROGRESS_DAYS } from "@/lib/db/progress";
import { streakFrom } from "@/lib/streak";

const noStore = { "Cache-Control": "private, no-store" };
// Only lectures practised within the window can contribute to a current streak.
const WINDOW_MS = PROGRESS_DAYS * 24 * 60 * 60 * 1000;
const MAX_LECTURES = 20;

/** { streak, today }: days in a row, and whether today already counts. */
export async function GET(request: Request) {
  const owner = await ownerFor(request);
  if (!owner?.signedIn) return NextResponse.json({ streak: 0, today: false }, { headers: noStore });
  try {
    const db = getGuestDb();
    const since = Date.now() - WINDOW_MS;
    const recent = (await db.listPractisedLectures(owner.id))
      .filter((l) => Date.parse(l.lastPractised) >= since)
      .slice(0, MAX_LECTURES);
    const rows = (await Promise.all(recent.map((l) => db.getDailyMastery(owner.id, l.lectureId)))).flat();
    const days = rows.filter((r) => r.explanations > 0).map((r) => r.day.slice(0, 10));
    return NextResponse.json(streakFrom(days), { headers: noStore });
  } catch (err) {
    // A streak is a nice-to-have: hide it rather than show an error.
    console.error("[streak] couldn't read practice days:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ streak: 0, today: false }, { headers: noStore });
  }
}
