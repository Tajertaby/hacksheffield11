// One teaching turn: grade what the student said against the lecture, decide Clueless's next move,
// and write the reply. Input is screened first and replies are checked so Clueless never states a
// fact the student hasn't said.

import { apiError } from "@/shared/api-error";
import { NextResponse } from "next/server";
import type { TurnRequest } from "@/shared/contract";
import { privateSession } from "@/lib/auth/account";
import { getGuestDb } from "@/lib/db";
import { invalidIds } from "@/lib/db/validate";
import { runTurn, TurnError } from "@/mastra/agents/clueless/turn";

const ID_FIELDS = ["sessionId", "userId", "lectureId", "conceptId"] as const;

/**
 * TurnRequest in, TurnResponse out. Can also stream status updates (grading, thinking, speaking)
 * when asked.
 */
export async function POST(request: Request) {
  let body: TurnRequest;
  try {
    body = (await request.json()) as TurnRequest;
  } catch {
    return apiError("Invalid JSON", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return apiError("Expected a turn object", 400);
  const missing = (["sessionId", "userId", "lectureId", "conceptId", "studentText"] as const).filter(
    (k) => typeof body[k] !== "string" || !body[k].trim(),
  );
  if (missing.length) return apiError(`Missing ${missing.join(", ")}`, 400);
  const badIds = invalidIds(body as unknown as Record<string, unknown>, ID_FIELDS);
  if (badIds.length) return apiError(`Invalid ${badIds.join(", ")}`, 400);
  if (
    typeof body.studentText !== "string" ||
    (body.history != null && !Array.isArray(body.history)) ||
    (body.pendingMistake != null && typeof body.pendingMistake !== "string")
  ) {
    return apiError("Invalid studentText, history or pendingMistake", 400);
  }

  if (body.studentText.length > 12000) return apiError("Explanation too long", 413);
  if (
    (body.history != null &&
      (!Array.isArray(body.history) ||
        body.history.some((m) => !m || !["student", "clueless"].includes(m.role) || typeof m.text !== "string"))) ||
    (body.pendingMistake != null && typeof body.pendingMistake !== "string")
  ) {
    return apiError("Invalid turn history or pending mistake", 400);
  }

  try {
    let db = getGuestDb();
    if (body.sessionId.startsWith("acct-")) {
      const owned = await privateSession(request, body.sessionId);
      if (!owned || owned.session.lectureId !== body.lectureId) return apiError("Session not found", 404);
      body.userId = owned.session.userId;
      db = owned.db;
    } else if (body.userId.startsWith("acct-")) return apiError("Invalid account session", 403);
    if (request.headers.get("accept")?.includes("text/event-stream")) {
      const encoder = new TextEncoder();
      let cancelled = false;
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          function send(event: string, data: unknown) {
            if (!cancelled) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          }
          try {
            const result = await runTurn(
              { ...body, history: body.history ?? [], pendingMistake: body.pendingMistake ?? null },
              db,
              (stage) => send("status", { stage }),
            );
            send("reply", { text: result.reply });
            send("done", result);
          } catch (err) {
            send("error", { code: "turn_failed", message: err instanceof TurnError ? err.message : "Turn failed." });
          } finally {
            if (!cancelled) controller.close();
          }
        },
        cancel() {
          cancelled = true;
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      });
    }
    const started = Date.now();
    const res = await runTurn(
      { ...body, history: body.history ?? [], pendingMistake: body.pendingMistake ?? null },
      db,
    );
    console.log(`[turn] ${res.move} in ${Date.now() - started}ms`);
    return NextResponse.json(res);
  } catch (err) {
    if (err instanceof TurnError) return apiError(err.message, err.status);
    console.error("[turn] failed:", err);
    return apiError("Turn failed", 500);
  }
}
