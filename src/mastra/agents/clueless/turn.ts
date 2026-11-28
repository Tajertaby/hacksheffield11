// Entry point for a teaching turn: validates the request, then runs the turn workflow
// (src/mastra/workflows/turn): screen → librarian → (grader ∥ persona) → respond.
import { RequestContext } from "@mastra/core/request-context";
import type { Db, TurnRequest, TurnResponse } from "@/shared/contract";
import { turnWorkflow, type TurnOutcome } from "@/mastra/workflows/turn";

export { clampReply } from "@/mastra/workflows/turn";

export class TurnError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function runTurn(rawReq: TurnRequest, db: Db): Promise<TurnResponse> {
  if (!rawReq.studentText?.trim()) throw new TurnError("studentText is required", 400);
  const pack = await db.getStudyPack(rawReq.lectureId);
  if (!pack) throw new TurnError(`Unknown lecture ${rawReq.lectureId}`, 404);
  const conceptIndex = pack.concepts.findIndex((c) => c.id === rawReq.conceptId);
  if (conceptIndex < 0) throw new TurnError(`Unknown concept ${rawReq.conceptId}`, 400);

  const requestContext = new RequestContext();
  requestContext.set("db", db);
  const run = await turnWorkflow.createRun();
  const result = await run.start({ inputData: { req: rawReq, pack, conceptIndex }, requestContext });
  if (result.status !== "success") {
    // Mastra returns a serialized error ({ message, name }), not an Error instance.
    const err = ("error" in result ? result.error : undefined) as { message?: unknown } | undefined;
    throw new Error(`Turn ${result.status}: ${typeof err?.message === "string" ? err.message : "unknown error"}`);
  }
  const outcome = result.result as TurnOutcome;
  if (outcome.kind === "error") throw new TurnError(outcome.message, outcome.status);
  return outcome.response;
}
