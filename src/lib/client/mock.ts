// Mock API for NEXT_PUBLIC_MOCK_API=true: the frontend runs end to end with no server or keys.

import type { GapReport, Session, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { localCreateSession, localReport, localTurn } from "./local-engine";

/** Always the demo lecture. */
export function mockGetStudyPack(lectureId: string): StudyPack | null {
  return lectureId === demoPack.lectureId ? demoPack : null;
}

/** A session that lives in the browser. */
export function mockCreateSession(userId: string, lectureId: string): Session {
  return localCreateSession(userId, lectureId);
}

/** A turn graded by the local engine. */
export function mockTurn(req: TurnRequest): TurnResponse {
  return localTurn(demoPack, req);
}

/** The report from the local engine. */
export function mockGetReport(sessionId: string): GapReport {
  return localReport(demoPack, sessionId);
}
