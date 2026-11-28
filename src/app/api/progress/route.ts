import { NextResponse } from "next/server";
import { ownerFor } from "@/lib/auth/limits";
import { getGuestDb } from "@/lib/db";
import { buildProgress } from "@/lib/db/progress";

const MAX_LECTURES = 8;

/**
 * GET /api/progress → the asker's own progress across every lecture they've practised:
 * the signed-in account, or this browser's anonymous id (x-clueless-user). The page polls this.
 */
export async function GET(request: Request) {
  const owner = await ownerFor(request);
  if (!owner) return NextResponse.json({ error: "Open the app in a browser to see your progress." }, { status: 400 });
  try {
    const db = getGuestDb();
    const practised = (await db.listPractisedLectures(owner.id)).slice(0, MAX_LECTURES);
    const lectures = (
      await Promise.all(
        practised.map(async (p) => {
          const pack = await db.getStudyPack(p.lectureId);
          if (!pack) return null;
          const rows = await db.getDailyMastery(owner.id, p.lectureId);
          const progress = buildProgress(pack, rows);
          const latest = progress.days.at(-1);
          return {
            lectureId: p.lectureId,
            title: pack.title,
            sessions: p.sessions,
            lastPractised: p.lastPractised,
            mastery: latest?.mastery ?? 0,
            concepts: latest?.concepts ?? pack.concepts.map((c) => ({ conceptId: c.id, name: c.name, mastery: 0 })),
            days: progress.days.map((d) => ({ day: d.day, mastery: d.mastery })),
            mistakesCaught: rows.reduce((n, r) => n + r.mistakesCaught, 0),
            mistakesMissed: rows.reduce((n, r) => n + r.mistakesMissed, 0),
          };
        }),
      )
    ).filter((l) => l !== null);
    return NextResponse.json(
      { signedIn: owner.signedIn, checkedAt: new Date().toISOString(), lectures },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    console.error("[progress] couldn't load progress:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Progress is unavailable right now. Try again in a minute." }, { status: 503 });
  }
}
