import { describe, expect, it } from "vitest";
import type { StudyPack } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { isLocalSession, localCreateSession, localReport, localTurn } from "./local-engine";

describe("local engine (offline mode)", () => {
  it("runs a full session to completion on any pack", () => {
    const pack: StudyPack = { ...demoPack, lectureId: "uploaded-1", title: "Uploaded" };
    const s = localCreateSession("u1", pack.lectureId);
    expect(isLocalSession(s.sessionId)).toBe(true);

    let conceptId: string = pack.concepts[0].id;
    let pending: string | null = null;
    const moves: string[] = [];
    for (let i = 0; i < 20; i++) {
      const res = localTurn(pack, {
        sessionId: s.sessionId,
        userId: "u1",
        lectureId: pack.lectureId,
        conceptId,
        studentText: "um I'm not sure",
        history: [],
        pendingMistake: pending,
      });
      moves.push(res.move);
      pending = res.move === "planted_mistake" ? res.plantedMistake : null;
      if (res.move === "understood") conceptId = res.nextConceptId!;
      if (res.move === "session_complete") break;
    }
    expect(moves[0]).toBe("planted_mistake");
    expect(moves.at(-1)).toBe("session_complete");

    const report = localReport(pack, s.sessionId);
    expect(report.mistakesPlanted).toBeGreaterThanOrEqual(1);
    expect(report.concepts.every((c) => c.status === "red")).toBe(true);
  });
});
