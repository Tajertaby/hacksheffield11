import { describe, expect, it } from "vitest";
import { decide, looksLikeCorrection, plantLine, type DecideInput } from "./engine";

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
  it("moves on after 4 turns, completing on the last concept", () => {
    const t4 = { ...base, conceptIndex: 2, turnInConcept: 4, mistakesPlantedInConcept: 1 };
    expect(decide(t4)).toBe("understood");
    expect(decide({ ...t4, isLastConcept: true })).toBe("session_complete");
  });
});
