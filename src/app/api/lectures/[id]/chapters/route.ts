// Topic chapters for a lecture recording, from the ML service. Cached per lecture because a
// transcript never changes; empty when the service isn't running.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";
import { chapterize, type MlChapter } from "@/lib/ml/client";

// A lecture's transcript never changes, so each lecture is chaptered once per server process.
const cache = new Map<string, MlChapter[]>();

/**
 * GET /api/lectures/[id]/chapters → topic chapters of the recording, from the ML service
 * (TF-IDF + TextTiling). Empty when there's no transcript or the ML service isn't running.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/lectures/[id]/chapters">) {
  const { id } = await ctx.params;
  if (!isValidId(id)) return apiError("Invalid lecture id", 400);
  const cached = cache.get(id);
  if (cached) return NextResponse.json({ chapters: cached });
  const pack = await getDb().getStudyPack(id);
  if (!pack) return apiError("Lecture not found", 404);
  const result = await chapterize(pack.transcript, Math.min(6, Math.max(1, pack.concepts.length + 1)));
  if (!result) return NextResponse.json({ chapters: [] });
  cache.set(id, result.chapters);
  return NextResponse.json({ chapters: result.chapters });
}
