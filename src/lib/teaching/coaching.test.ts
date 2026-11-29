import { describe, expect, it } from "vitest";
import { reviewReason, pickHintArm, analogy } from "./coaching";
import { demoPack } from "@/shared/fixtures/demo-pack";
import { explainConcept } from "@/shared/explanation";
describe("coaching", () => {
  it.each([
    ["Flag this fact", 1, [1], "flagged fact"],
    ["I disagree with my grade", 0.9, [1], "grade dispute"],
    ["Another example", 0.49, [0.4], "low confidence"],
    ["Another example", 0.5, [0.5, 0.4, 0.5], "three turns without progress"],
    ["Another example", 0.5, [0.5, 0.4, 0.8], null],
  ] as const)("routes %s at confidence %s", (text, confidence, scores, expected) =>
    expect(reviewReason(text, confidence, [...scores])).toBe(expected),
  );
  it("uses the learner's chosen interest and style", () => {
    const profile = { name: "Alex", interests: ["football"], style: "examples" as const };
    expect(pickHintArm(profile, [])).toBe("football:examples");
    expect(analogy("football", profile.style, "collisions")).toContain("football");
    expect(explainConcept(demoPack.concepts[0], profile)).toContain(demoPack.concepts[0].summary);
  });
});
