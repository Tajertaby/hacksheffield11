import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { userId?: string; lectureId?: string } | null;
  if (!body?.userId || !body.lectureId) {
    return NextResponse.json({ error: "userId and lectureId are required" }, { status: 400 });
  }
  const db = getDb();
  if (!(await db.getStudyPack(body.lectureId))) {
    return NextResponse.json({ error: "Lecture not found" }, { status: 404 });
  }
  return NextResponse.json(await db.createSession(body.userId, body.lectureId));
}
