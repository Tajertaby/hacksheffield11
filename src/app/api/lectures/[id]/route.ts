// Returns a study pack by id. The teach page also caches it on the device so the lecture keeps
// working offline.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

/** The study pack for one lecture, or 404. */
export async function GET(_req: Request, ctx: RouteContext<"/api/lectures/[id]">) {
  const { id } = await ctx.params;
  if (!isValidId(id)) return apiError("Invalid lecture id", 400);
  const pack = await getDb().getStudyPack(id);
  if (!pack) return apiError("Lecture not found", 404);
  return NextResponse.json(pack);
}
