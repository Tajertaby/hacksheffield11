// Checks the "your tree grew" messages at each kind of milestone.
import { describe, expect, it } from "vitest";
import { FEATURE_STEP, FULL_TREE, growthMessage } from "./tree";

describe("growthMessage", () => {
  it("says nothing when the points didn't go up", () => {
    expect(growthMessage(120, 120)).toBeNull();
    expect(growthMessage(120, 80)).toBeNull();
  });

  it("counts down to a full tree while it's still growing", () => {
    expect(growthMessage(100, 160)?.text).toBe("+60 points. Your tree grew! 340 more until it's fully grown.");
  });

  it("celebrates reaching a full tree", () => {
    expect(growthMessage(FULL_TREE - 10, FULL_TREE + 30)?.spoken).toMatch(/fully grown/);
  });

  it("announces something new each FEATURE_STEP after that", () => {
    expect(growthMessage(FULL_TREE + 90, FULL_TREE + FEATURE_STEP + 5)?.text).toMatch(/Something new appeared/);
    expect(growthMessage(FULL_TREE + 10, FULL_TREE + 40)?.text).toBe(
      `+30 points. Something new appears at ${FULL_TREE + FEATURE_STEP}.`,
    );
  });
});
