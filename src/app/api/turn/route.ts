import { NextResponse } from "next/server";
import type { TurnRequest } from "@/shared/contract";
import { getDb } from "@/lib/db";
import { runTurn, TurnError } from "@/mastra/agents/clueless/turn";

export async function POST(request: Request) {
  let body: TurnRequest;
  try {
    body = (await request.json()) as TurnRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const missing = (["sessionId", "userId", "lectureId", "conceptId", "studentText"] as const).filter((k) => !body[k]);
  if (missing.length) return NextResponse.json({ error: `Missing ${missing.join(", ")}` }, { status: 400 });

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
