import { NextResponse } from "next/server";
import { privateSession } from "@/lib/auth/account";
import { getGuestDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) return NextResponse.json({ error: "sessionId is required" }, { status: 400 });
  if (!isValidId(sessionId)) return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  let db = getGuestDb();
  try {
    if (sessionId.startsWith("acct-")) {
      const owned = await privateSession(request, sessionId);
      if (!owned) return NextResponse.json({ error: "Session not found" }, { status: 404 });
      db = owned.db;
    }
    const report = await db.getGapReport(sessionId);
    if (!report) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    // Account sessions read Postgres directly (no in-memory fallback). The client then shows
    // its saved copy of the report, so a 503 here is recoverable.
    console.error("[report] couldn't load report:", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Reports are temporarily unavailable" }, { status: 503 });
  }
}
