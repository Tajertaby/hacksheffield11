// Fact Catcher rules: speed ramp, points and the endless dealer.
import { describe, expect, it } from "vitest";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { catchPoints, dealer, fallSpeed } from "./fact-catcher";

describe("fallSpeed", () => {
  it("speeds up each round up to a cap", () => {
    expect(fallSpeed(0, false)).toBe(60);
    expect(fallSpeed(5, false)).toBe(100);
    expect(fallSpeed(100, false)).toBe(170);
  });

  it("stays slow in relaxed mode", () => {
    expect(fallSpeed(0, true)).toBe(fallSpeed(50, true));
  });
});

describe("catchPoints", () => {
  it("multiplies with the streak", () => {
    expect([1, 3, 5].map(catchPoints)).toEqual([100, 200, 300]);
  });
});

describe("dealer", () => {
  it("deals every statement before repeating, then keeps going", () => {
    const total = demoPack.concepts.reduce((n, c) => n + c.keyFacts.length + c.misconceptions.length, 0);
    const next = dealer(demoPack);
    const first = Array.from({ length: total }, () => next().text);
    expect(new Set(first).size).toBe(total);
    const more = Array.from({ length: total * 2 }, () => next());
    expect(more.every(Boolean)).toBe(true);
    for (let i = 1; i < more.length; i++) expect(more[i].text).not.toBe(more[i - 1].text);
  });
});
