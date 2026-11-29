// Your own progress across every lecture you've practised, for the live progress page. Today's
// numbers come from raw events, so new practice shows up within seconds.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { ownerFor } from "@/lib/auth/limits";
import { getGuestDb } from "@/lib/db";
import { buildProgress } from "@/lib/db/progress";
import { isValidId } from "@/lib/db/validate";
import { mlEnabled, traceMastery, type MlMastery } from "@/lib/ml/client";

const MAX_LECTURES = 8;
// The knowledge-tracing prior (ml-service/app/mastery.py P_INIT): what an untaught idea counts as.
const UNTAUGHT_P_KNOWN = 0.2;

/**
 * The service only scores ideas it has seen events for. Readiness covers the whole lecture, so
 * untaught ideas count at the prior, and they're reviewed after the weak ones already practised.
 */
function knowledgeFor(concepts: { id: string }[], traced: MlMastery) {
  const pKnown = Object.fromEntries(traced.concepts.map((c) => [c.conceptId, c.pKnown]));
  const readiness = concepts.length
    ? concepts.reduce((sum, c) => sum + (pKnown[c.id] ?? UNTAUGHT_P_KNOWN), 0) / concepts.length
    : 0;
  const untaught = concepts.filter((c) => pKnown[c.id] === undefined).map((c) => c.id);
  return { readiness, pKnown, reviewNext: [...traced.reviewNext, ...untaught] };
}

/**
 * GET /api/progress → the asker's own progress across every lecture they've practised:
 * the signed-in account, or this browser's anonymous id (x-clueless-user). The page polls this.
 */
export async function GET(request: Request) {
  const owner = await ownerFor(request);
  if (!owner) return apiError("Open the app in a browser to see your progress.", 400);
  try {
    const db = getGuestDb();
    const practised = (await db.listPractisedLectures(owner.id)).slice(0, MAX_LECTURES);
    // Knowledge tracing (ML service) looks at the whole event history, per lecture.
    const history = mlEnabled() ? (await db.exportUserData(owner.id)).events : [];
    const lectures = (
      await Promise.all(
        practised.map(async (p) => {
          const pack = await db.getStudyPack(p.lectureId);
          if (!pack) return null;
          const rows = await db.getDailyMastery(owner.id, p.lectureId);
          const progress = buildProgress(pack, rows);
          const latest = progress.days.at(-1);
          const traced = await traceMastery(
            history
              .filter((e) => e.lectureId === p.lectureId)
              .map(({ time, conceptId, eventType, score }) => ({ time, conceptId, eventType, score })),
          );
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
            // Null when the ML service is off or unreachable: the page then shows only the scores above.
            knowledge: traced ? knowledgeFor(pack.concepts, traced) : null,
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
    return apiError("Progress is unavailable right now. Try again in a minute.", 503);
  }
}

/**
 * DELETE /api/progress?lectureId= → remove a lecture from your history: your sessions and teach
 * events for it go, so it disappears from progress and "Recent practice". The lecture itself
 * (shared content) stays. Needs the x-clueless-account header so another site can't trigger it.
 */
export async function DELETE(request: Request) {
  const lectureId = new URL(request.url).searchParams.get("lectureId");
  if (request.headers.get("x-clueless-account") !== "1" || !lectureId || !isValidId(lectureId)) {
    return apiError("Invalid request.", 400);
  }
  const owner = await ownerFor(request);
  if (!owner) return apiError("Nothing to remove.", 400);
  try {
    const deleted = await getGuestDb().deleteUserLecture(owner.id, lectureId);
    return NextResponse.json({ ok: true, deleted }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[progress] couldn't remove lecture:", err instanceof Error ? err.message : String(err));
    return apiError("Couldn't remove it just now. Try again in a minute.", 503);
  }
}
