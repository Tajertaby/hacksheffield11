import { describe, expect, it } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { mockCreateSession, mockGetReport, mockTurn } from "./mock";

describe("mock API", () => {
  it("plants a mistake on concept 1, then grades and reports", () => {
    const s = mockCreateSession("u1", demoPack.lectureId);
    const base = {
      sessionId: s.sessionId,
      userId: "u1",
      lectureId: demoPack.lectureId,
      conceptId: "hashing",
      history: [],
    };

    const first = mockTurn({
      ...base,
      studentText: "A hash function turns a key into an integer.",
      pendingMistake: null,
    });
    expect(first.move).toBe("planted_mistake");
    expect(first.plantedMistake).toBeTruthy();

    const second = mockTurn({
      ...base,
      studentText:
        "No, that's wrong. The hash function is deterministic, the index is the hash modulo the number of buckets, so lookup insert and delete are O(1) on average.",
      pendingMistake: first.plantedMistake,
    });
    expect(second.grade.caughtMistake).toBe(true);
    expect(second.move).toBe("understood");
    expect(second.nextConceptId).toBe("collisions");

    const report = mockGetReport(s.sessionId);
    expect(report.mistakesCaught).toBe(1);
    expect(report.concepts[0].status).toBe("green");
    expect(report.concepts[1].status).toBe("red");
  });
});
