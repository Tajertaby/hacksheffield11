import { describe, expect, it } from "vitest";
import type { TeachEvent } from "./contract";
import {
  buildGapReport,
  conceptProgress,
  decide,
  eventsForTurn,
  factCovered,
  heuristicGrade,
  looksLikeCorrection,
  plantLine,
  scoreOf,
  type DecideInput,
} from "./engine";
import { demoPack } from "./fixtures/demo-pack";

const [hashing, , resizing] = demoPack.concepts;

describe("factCovered", () => {
  it("needs enough of the fact's meaningful words", () => {
    const fact = "The index is the hash modulo the number of buckets";
    expect(factCovered(fact, "you take the hash MODULO the number of buckets")).toBe(true);
    expect(factCovered(fact, "something about buckets")).toBe(false);
  });
  it("never covers a fact made only of short words", () => {
    expect(factCovered("O(1) is it", "O(1) is it")).toBe(false);
  });
});

describe("scoreOf", () => {
  it("is the share of covered facts; wrong counts as not covered", () => {
    expect(scoreOf([])).toBe(0);
    expect(scoreOf([{ status: "covered" }, { status: "wrong" }, { status: "missing" }, { status: "covered" }])).toBe(
      0.5,
    );
  });
});

describe("heuristicGrade", () => {
  it("credits facts said in any earlier turn of the concept", () => {
    const g = heuristicGrade(
      hashing,
      ["A hash function turns a key into an integer", "then you take it modulo the number of buckets for the index"],
      null,
      "then you take it modulo the number of buckets for the index",
    );
    expect(g.factStatuses[0].status).toBe("covered");
    expect(g.factStatuses[1].status).toBe("covered");
    expect(g.factStatuses[3].status).toBe("missing");
    expect(g.factStatuses.map((f) => f.fact)).toEqual(hashing.keyFacts);
  });
  it("only judges a catch when a mistake is pending, and only from the latest turn", () => {
    expect(heuristicGrade(hashing, ["no, wrong"], null, "no, wrong").caughtMistake).toBeNull();
    expect(heuristicGrade(hashing, ["no, wrong"], "m", "no, wrong").caughtMistake).toBe(true);
    expect(heuristicGrade(hashing, ["no, wrong", "yeah exactly"], "m", "yeah exactly").caughtMistake).toBe(false);
  });
});

describe("eventsForTurn", () => {
  const base = { sessionId: "s", userId: "u", lectureId: "l", conceptId: "c", time: "2026-01-01T00:00:00.000Z" };
  const grade = {
    factStatuses: [
      { fact: "A", status: "covered" as const },
      { fact: "B", status: "missing" as const },
      { fact: "C", status: "wrong" as const },
    ],
    score: 1 / 3,
    caughtMistake: true,
  };

  it("logs a caught mistake, then missed facts (including wrong ones) when the concept ends", () => {
    const ev = eventsForTurn({ ...base, grade, move: "understood", pendingMistake: "M" });
    expect(ev.map((e) => [e.eventType, e.detail])).toEqual([
      ["explained", undefined],
      ["caught_mistake", "M"],
      ["missed_fact", "B"],
      ["missed_fact", "C"],
      ["understood", undefined],
    ]);
    expect(ev.every((e) => e.score === 1 / 3 && e.time === base.time)).toBe(true);
  });
  it("logs a fell-for when the pending mistake wasn't caught, and no missed facts mid-concept", () => {
    const ev = eventsForTurn({
      ...base,
      grade: { ...grade, caughtMistake: false },
      move: "naive_question",
      pendingMistake: "M",
    });
    expect(ev.map((e) => e.eventType)).toEqual(["explained", "fell_for_mistake"]);
  });
  it("logs only 'explained' on a plain turn", () => {
    const ev = eventsForTurn({
      ...base,
      grade: { ...grade, caughtMistake: null },
      move: "naive_question",
      pendingMistake: null,
    });
    expect(ev.map((e) => e.eventType)).toEqual(["explained"]);
  });
});

// Builds TeachEvents tersely for report tests.
const ev = (conceptId: string, eventType: TeachEvent["eventType"], score = 0, detail?: string, sessionId = "s1") =>
  ({
    time: "2026-01-01T00:00:00.000Z",
    sessionId,
    userId: "u",
    lectureId: demoPack.lectureId,
    conceptId,
    eventType,
    score,
    detail,
  }) satisfies TeachEvent;

describe("conceptProgress", () => {
  it("counts turns and resolved mistakes for one session + concept only", () => {
    const p = conceptProgress(
      [
        ev("hashing", "explained"),
        ev("hashing", "caught_mistake"),
        ev("hashing", "explained"),
        ev("hashing", "explained", 0, undefined, "other-session"),
        ev("collisions", "explained"),
      ],
      "s1",
      "hashing",
    );
    expect(p).toEqual({ turnsSoFar: 2, mistakesResolved: 1 });
  });
});

describe("buildGapReport", () => {
  it("reports untaught concepts as red with every key fact as a gap", () => {
    const r = buildGapReport(demoPack, "s1", []);
    expect(r.mistakesPlanted).toBe(0);
    expect(r.concepts.map((c) => c.status)).toEqual(["red", "red", "red"]);
    expect(r.concepts[0].gaps).toEqual(hashing.keyFacts);
    expect(r.concepts[0].rewatch).toEqual({ tStart: hashing.tStart, tEnd: hashing.tEnd });
  });

  it("uses the best explanation score, penalises falling for a mistake, and lists gaps", () => {
    const r = buildGapReport(demoPack, "s1", [
      ev("hashing", "explained", 0.5),
      ev("hashing", "caught_mistake", 1, "sorted"),
      ev("hashing", "explained", 1),
      ev("hashing", "understood", 1),
      ev("collisions", "explained", 0.8),
      ev("collisions", "fell_for_mistake", 0.8, "never collide"),
      ev("collisions", "missed_fact", 0.8, "Worst case is O(n)"),
      ev("collisions", "understood", 0.8),
      ev("resizing", "explained", 0.1),
      ev("resizing", "fell_for_mistake", 0.1, "copy over"),
      ev("resizing", "explained", 1, undefined, "someone-else"),
    ]);
    expect(r.mistakesPlanted).toBe(3);
    expect(r.mistakesCaught).toBe(1);

    const [h, c, z] = r.concepts;
    expect([h.mastery, h.status, h.gaps]).toEqual([1, "green", []]);
    expect(c.mastery).toBeCloseTo(0.55);
    expect(c.status).toBe("yellow");
    expect(c.gaps).toEqual(["Worst case is O(n)", 'You let this slide: "never collide"']);
    // Penalty never goes below zero; the concept was never finished, so every fact is a gap.
    expect([z.mastery, z.status]).toEqual([0, "red"]);
    expect(z.gaps).toEqual(resizing.keyFacts);
  });
});

describe("looksLikeCorrection", () => {
  it("spots real corrections", () => {
    for (const t of ["No, that's wrong", "Actually it's not sorted", "That isn't how it works", "It never does that"]) {
      expect(looksLikeCorrection(t)).toBe(true);
    }
  });
  it("ignores hedges", () => {
    for (const t of [
      "I'm not sure, what else do you want to know?",
      "I don't really remember that part.",
      "Not sure, something about conditions?",
      "I don't know",
      "no idea tbh",
    ]) {
      expect(looksLikeCorrection(t)).toBe(false);
    }
  });
  it("still catches a correction next to a hedge", () => {
    expect(looksLikeCorrection("I'm not sure why, but that's wrong")).toBe(true);
  });
});

describe("plantLine", () => {
  it("doesn't double the full stop", () => {
    expect(plantLine("Binary search checks every element.")).toBe(
      "Oh I get it! So basically, binary search checks every element.",
    );
    expect(plantLine("It is sorted")).toBe("Oh I get it! So basically, it is sorted.");
  });
});

const base: DecideInput = {
  conceptIndex: 0,
  isLastConcept: false,
  turnInConcept: 1,
  score: 0,
  mistakesPlantedInConcept: 0,
  pendingMistake: null,
  hasMisconceptions: true,
};

describe("decide", () => {
  it("always plants on concept 1's first turn", () => {
    expect(decide(base)).toBe("planted_mistake");
    expect(decide({ ...base, score: 1 })).toBe("planted_mistake");
  });
  it("never plants twice in a concept", () => {
    expect(decide({ ...base, turnInConcept: 2, mistakesPlantedInConcept: 1 })).toBe("naive_question");
  });
  it("doesn't plant while answering a pending mistake", () => {
    expect(decide({ ...base, turnInConcept: 2, pendingMistake: "x", mistakesPlantedInConcept: 1, score: 0.8 })).toBe(
      "understood",
    );
  });
  it("plants on later concepts only when the student is doing well", () => {
    expect(decide({ ...base, conceptIndex: 1, turnInConcept: 1, score: 0.9 })).toBe("understood");
    expect(decide({ ...base, conceptIndex: 1, turnInConcept: 2, score: 0.5 })).toBe("planted_mistake");
    expect(decide({ ...base, conceptIndex: 1, turnInConcept: 2, score: 0.25 })).toBe("naive_question");
  });
  it("never plants without misconceptions, even on concept 1", () => {
    expect(decide({ ...base, hasMisconceptions: false })).toBe("naive_question");
  });
  it("doesn't plant on the 4th turn: it moves on instead", () => {
    expect(decide({ ...base, conceptIndex: 1, turnInConcept: 4, score: 0.6 })).toBe("understood");
  });
  it("moves on after 4 turns, completing on the last concept", () => {
    const t4 = { ...base, conceptIndex: 2, turnInConcept: 4, mistakesPlantedInConcept: 1 };
    expect(decide(t4)).toBe("understood");
    expect(decide({ ...t4, isLastConcept: true })).toBe("session_complete");
  });
});
