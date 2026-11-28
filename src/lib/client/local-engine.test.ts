import { afterEach, describe, expect, it, vi } from "vitest";
import type { StudyPack } from "@/shared/contract";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { isLocalSession, localCreateSession, localReport, localTurn, rememberTurn } from "./local-engine";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local engine (offline mode)", () => {
  it("keeps earlier online grades when the connection and persistent storage fail", () => {
    vi.stubGlobal("localStorage", {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("quota");
      },
    });
    const sessionId = "local-shadow";
    const concept = demoPack.concepts[0];
    const req = {
      sessionId,
      userId: "u",
      lectureId: demoPack.lectureId,
      conceptId: concept.id,
      studentText: concept.keyFacts.join(" "),
      history: [],
      pendingMistake: null,
    };
    rememberTurn(demoPack.lectureId, req, {
      reply: "So they're sorted!",
      move: "planted_mistake",
      conceptId: concept.id,
      nextConceptId: null,
      plantedMistake: concept.misconceptions[0],
      grade: {
        score: 1,
        caughtMistake: null,
        factStatuses: concept.keyFacts.map((fact) => ({ fact, status: "covered" })),
      },
    });
    localTurn(demoPack, { ...req, studentText: "No, that's incorrect.", pendingMistake: concept.misconceptions[0] });
    const report = localReport(demoPack, sessionId);
    expect(report.mistakesCaught).toBe(1);
    expect(report.concepts[0].mastery).toBe(1);
  });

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
