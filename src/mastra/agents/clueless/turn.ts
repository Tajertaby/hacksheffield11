// Entry point for a teaching turn: validates the request, then runs the turn workflow
// (src/mastra/workflows/turn): screen → librarian → (grader ∥ persona) → respond.
import { saveTrace } from "@/lib/teaching/trace";
import type { AgentTrace, TeachingStatus } from "@/shared/contract";
import { RequestContext } from "@mastra/core/request-context";
import type { Db, TurnRequest, TurnResponse } from "@/shared/contract";
import { turnWorkflow, type TurnOutcome } from "@/mastra/workflows/turn";

export { clampReply } from "@/mastra/workflows/turn";

/**
 * An error with an HTTP status, so the route can answer 404 for an unknown lecture instead of 500.
 */
export class TurnError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/**
 * One full turn: screen the input, grade it, decide the move, write and check the reply, and log
 * the events.
 */
export async function runTurn(
  rawReq: TurnRequest,
  db: Db,
  onStatus?: (stage: TeachingStatus["stage"]) => void,
): Promise<TurnResponse> {
  if (!rawReq.studentText?.trim()) throw new TurnError("studentText is required", 400);
  const pack = await db.getStudyPack(rawReq.lectureId);
  if (!pack) throw new TurnError(`Unknown lecture ${rawReq.lectureId}`, 404);
  const conceptIndex = pack.concepts.findIndex((c) => c.id === rawReq.conceptId);
  if (conceptIndex < 0) throw new TurnError(`Unknown concept ${rawReq.conceptId}`, 400);

  const requestContext = new RequestContext();
  requestContext.set("db", db);
  const steps: AgentTrace[] = [];
  const started = performance.now();
  requestContext.set("observe", (step: string) => {
    steps.push({ step, elapsedMs: Math.round(performance.now() - started) });
    if (step === "Grader") onStatus?.("grading");
    if (step === "Supervisor") onStatus?.("thinking");
  });
  const run = await turnWorkflow.createRun();
  const result = await run.start({ inputData: { req: rawReq, pack, conceptIndex }, requestContext });
  if (result.status !== "success") {
    // Mastra returns a serialized error ({ message, name }), not an Error instance.
    const err = ("error" in result ? result.error : undefined) as { message?: unknown } | undefined;
    throw new Error(`Turn ${result.status}: ${typeof err?.message === "string" ? err.message : "unknown error"}`);
  }
  const outcome = result.result as TurnOutcome;
  if (outcome.kind === "error") throw new TurnError(outcome.message, outcome.status);
  const response = outcome.response;
  response.turnId = crypto.randomUUID();
  response.grade.confidence = outcome.trace?.confidence ?? null;
  response.citations = outcome.trace?.citations ?? [];
  await saveTrace(rawReq.sessionId, {
    turnId: response.turnId,
    conceptId: response.conceptId,
    score: response.grade.score,
    steps,
    confidence: response.grade.confidence,
    citations: response.citations,
    move: response.move,
  }).catch(() => {
    console.warn("[traces] Could not save the trace for the completed turn.");
  });
  onStatus?.("speaking");
  return response;
}
