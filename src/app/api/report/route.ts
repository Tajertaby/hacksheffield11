import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import { privateSession } from "@/lib/auth/account";
import { getGuestDb } from "@/lib/db";
import { isValidId } from "@/lib/db/validate";

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) return apiError("sessionId is required", 400);
  if (!isValidId(sessionId)) return apiError("Invalid sessionId", 400);
  let db = getGuestDb();
  try {
    if (sessionId.startsWith("acct-")) {
      const owned = await privateSession(request, sessionId);
      if (!owned) return apiError("Session not found", 404);
      db = owned.db;
    }
    const report = await db.getGapReport(sessionId);
    if (!report) return apiError("Session not found", 404);
    return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    // Account sessions read Postgres directly (no in-memory fallback). The client then shows
    // its saved copy of the report, so a 503 here is recoverable.
    console.error("[report] couldn't load report:", err instanceof Error ? err.message : String(err));
    return apiError("Reports are temporarily unavailable", 503);
  }
}
