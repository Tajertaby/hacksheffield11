import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

export async function GET(_req: Request, ctx: RouteContext<"/api/lectures/[id]">) {
  const { id } = await ctx.params;
  if (!isValidId(id)) return NextResponse.json({ error: "Invalid lecture id" }, { status: 400 });
  const pack = await getDb().getStudyPack(id);
  if (!pack) return NextResponse.json({ error: "Lecture not found" }, { status: 404 });
  return NextResponse.json(pack);
}
