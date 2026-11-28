// Mock API (NEXT_PUBLIC_MOCK_API=true): the on-device engine running on the demo pack.
import type { GapReport, Session, StudyPack, TurnRequest, TurnResponse } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { localCreateSession, localReport, localTurn } from "./local-engine";

export function mockGetStudyPack(lectureId: string): StudyPack | null {
  return lectureId === demoPack.lectureId ? demoPack : null;
}

export function mockCreateSession(userId: string, lectureId: string): Session {
  return localCreateSession(userId, lectureId);
}

export function mockTurn(req: TurnRequest): TurnResponse {
  return localTurn(demoPack, req);
}

export function mockGetReport(sessionId: string): GapReport {
  return localReport(demoPack, sessionId);
}
