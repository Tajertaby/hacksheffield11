import { NextResponse } from "next/server";
import type { TurnRequest } from "@/shared/contract";
import { privateSession } from "@/lib/auth/account";
import { getGuestDb } from "@/lib/db";
import { invalidIds } from "@/lib/db/validate";
import { runTurn, TurnError } from "@/mastra/agents/clueless/turn";

const ID_FIELDS = ["sessionId", "userId", "lectureId", "conceptId"] as const;

export async function POST(request: Request) {
  let body: TurnRequest;
  try {
    body = (await request.json()) as TurnRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    return NextResponse.json({ error: "Expected a turn object" }, { status: 400 });
  const missing = (["sessionId", "userId", "lectureId", "conceptId", "studentText"] as const).filter(
    (k) => typeof body[k] !== "string" || !body[k].trim(),
  );
  if (missing.length) return NextResponse.json({ error: `Missing ${missing.join(", ")}` }, { status: 400 });
  const badIds = invalidIds(body as unknown as Record<string, unknown>, ID_FIELDS);
  if (badIds.length) return NextResponse.json({ error: `Invalid ${badIds.join(", ")}` }, { status: 400 });
  if (
    typeof body.studentText !== "string" ||
    (body.history != null && !Array.isArray(body.history)) ||
    (body.pendingMistake != null && typeof body.pendingMistake !== "string")
  ) {
    return NextResponse.json({ error: "Invalid studentText, history or pendingMistake" }, { status: 400 });
  }

  if (body.studentText.length > 12000) return NextResponse.json({ error: "Explanation too long" }, { status: 413 });
  if (
    (body.history != null &&
      (!Array.isArray(body.history) ||
        body.history.some((m) => !m || !["student", "clueless"].includes(m.role) || typeof m.text !== "string"))) ||
    (body.pendingMistake != null && typeof body.pendingMistake !== "string")
  ) {
    return NextResponse.json({ error: "Invalid turn history or pending mistake" }, { status: 400 });
  }

  try {
    let db = getGuestDb();
    if (body.sessionId.startsWith("acct-")) {
      const owned = await privateSession(request, body.sessionId);
      if (!owned || owned.session.lectureId !== body.lectureId)
        return NextResponse.json({ error: "Session not found" }, { status: 404 });
      body.userId = owned.session.userId;
      db = owned.db;
    } else if (body.userId.startsWith("acct-"))
      return NextResponse.json({ error: "Invalid account session" }, { status: 403 });
    const started = Date.now();
    const res = await runTurn(
      { ...body, history: body.history ?? [], pendingMistake: body.pendingMistake ?? null },
      db,
    );
    console.log(`[turn] ${res.move} in ${Date.now() - started}ms`);
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof TurnError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[turn] failed:", err);
    return NextResponse.json({ error: "Turn failed" }, { status: 500 });
  }
}
