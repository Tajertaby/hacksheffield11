// Myth or Fact: deck building from the demo pack, and scoring with speed and combos.
import { describe, expect, it } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { buildDeck, multiplier, pointsFor } from "./myth-or-fact";

/** Deterministic random numbers, so the deck is the same every run. */
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("buildDeck", () => {
  it("mixes facts and myths, about half each", () => {
    const deck = buildDeck(demoPack, 10, seeded(7));
    expect(deck).toHaveLength(10);
    const myths = deck.filter((c) => !c.isFact).length;
    expect(myths).toBeGreaterThan(0);
    expect(myths).toBeLessThanOrEqual(5);
    expect(new Set(deck.map((c) => c.text)).size).toBe(10);
  });

  it("uses the pack's own statements, labelled correctly", () => {
    for (const card of buildDeck(demoPack, 10, seeded(3))) {
      const concept = demoPack.concepts.find((c) => c.id === card.conceptId)!;
      expect(card.isFact ? concept.keyFacts : concept.misconceptions).toContain(card.text);
    }
  });

  it("returns fewer cards for a small pack", () => {
    const tiny = { ...demoPack, concepts: [{ ...demoPack.concepts[0], keyFacts: ["a"], misconceptions: ["b"] }] };
    expect(buildDeck(tiny, 10, seeded(1))).toHaveLength(2);
  });
});

describe("scoring", () => {
  it("rewards speed and combos", () => {
    expect(pointsFor(true, 1, 1)).toBe(150);
    expect(pointsFor(true, 0, 1)).toBe(100);
    expect(pointsFor(true, 0.5, 3)).toBe(250);
    expect(pointsFor(true, 0, 5)).toBe(300);
    expect(pointsFor(false, 1, 5)).toBe(0);
  });

  it("steps the multiplier at 3 and 5 in a row", () => {
    expect([1, 2, 3, 4, 5, 9].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});
