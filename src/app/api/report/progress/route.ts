// Mastery per day for one session's student and lecture, for the chart on the report. Account
// sessions are only readable by their owner.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { privateSession } from "@/lib/auth/account";
import { getDb, getGuestDb } from "@/lib/db";
import { buildProgress } from "@/lib/db/progress";
import { isValidId } from "@/lib/db/validate";

/** GET /api/report/progress?sessionId= → mastery per day for that session's student and lecture. */
export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) return apiError("sessionId is required", 400);
  if (!isValidId(sessionId)) return apiError("Invalid sessionId", 400);
  try {
    // Account sessions are private: only their signed-in owner may read the history.
    if (sessionId.startsWith("acct-") && !(await privateSession(request, sessionId))) {
      return apiError("Session not found", 404);
    }
    const db = sessionId.startsWith("acct-") ? getDb() : getGuestDb();
    const session = await db.getSession(sessionId);
    const pack = session && (await db.getStudyPack(session.lectureId));
    if (!session || !pack) return apiError("Session not found", 404);
    return NextResponse.json(buildProgress(pack, await db.getDailyMastery(session.userId, session.lectureId)), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[progress] couldn't load progress:", err instanceof Error ? err.message : String(err));
    return apiError("Progress is temporarily unavailable", 503);
  }
}
