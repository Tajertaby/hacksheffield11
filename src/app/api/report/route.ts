import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  if (!isValidId(sessionId)) return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  const report = await getDb().getGapReport(sessionId);
  if (!report) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  return NextResponse.json(report);
}
