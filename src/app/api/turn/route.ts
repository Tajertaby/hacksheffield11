import { NextResponse } from "next/server";
import type { TurnRequest } from "@/shared/contract";
import { getDb } from "@/lib/db";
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
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const missing = (["sessionId", "userId", "lectureId", "conceptId", "studentText"] as const).filter((k) => !body[k]);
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

  try {
    const started = Date.now();
    const res = await runTurn(
      { ...body, history: body.history ?? [], pendingMistake: body.pendingMistake ?? null },
      getDb(),
    );
    console.log(`[turn] ${res.move} in ${Date.now() - started}ms`);
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof TurnError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[turn] failed:", err);
    return NextResponse.json({ error: "Turn failed" }, { status: 500 });
  }
}
