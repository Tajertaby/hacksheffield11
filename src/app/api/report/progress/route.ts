import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { buildProgress } from "@/lib/db/progress";
import { isValidId } from "@/lib/db/validate";

/** GET /api/report/progress?sessionId= → mastery per day for that session's student and lecture. */
export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  if (!isValidId(sessionId)) return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  const db = getDb();
  const session = await db.getSession(sessionId);
  const pack = session && (await db.getStudyPack(session.lectureId));
  if (!session || !pack) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  return NextResponse.json(buildProgress(pack, await db.getDailyMastery(session.userId, session.lectureId)));
}
