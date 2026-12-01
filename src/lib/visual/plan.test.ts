// Checks the visual-explanation plan helpers: tidying, the offline plan and spotting requests.
import { describe, expect, it } from "vitest";
import { fallbackPlan, isVisualRequest, planSchema, tidyPlan } from "./plan";

const concept = {
  id: "c1",
  name: "Layered network architecture",
  summary: "Network software is split into layers, each serving the one above.",
  keyFacts: [
    "Each layer provides services to the layer above.",
    "A layer hides its implementation details.",
    "Layers talk to their peers using protocols.",
  ],
  misconceptions: [],
  naiveQuestions: [],
  tStart: 0,
  tEnd: 60,
};

describe("tidyPlan", () => {
  it("drops arrows and highlights that point at missing boxes", () => {
    const plan = tidyPlan({
      title: " T ",
      scenes: [
        {
          narration: "a",
          layout: "stack",
          items: [{ label: "x" }, { label: "y" }],
          arrows: [
            { from: 0, to: 1 },
            { from: 0, to: 4 },
            { from: 1, to: 1 },
          ],
          highlight: 3,
        },
        { narration: "b", layout: "focus", items: [{ label: "z" }] },
      ],
    });
    expect(plan.title).toBe("T");
    expect(plan.scenes[0].arrows).toEqual([{ from: 0, to: 1 }]);
    expect(plan.scenes[0].highlight).toBeUndefined();
  });

  it("adds step arrows to flows and closes cycles", () => {
    const plan = tidyPlan({
      title: "T",
      scenes: [
        { narration: "a", layout: "flow", items: [{ label: "1" }, { label: "2" }, { label: "3" }] },
        { narration: "b", layout: "cycle", items: [{ label: "1" }, { label: "2" }, { label: "3" }] },
      ],
    });
    expect(plan.scenes[0].arrows).toHaveLength(2);
    expect(plan.scenes[1].arrows).toContainEqual({ from: 2, to: 0 });
  });
});

describe("fallbackPlan", () => {
  it("is a valid plan built only from the lecture's words", () => {
    const plan = fallbackPlan(concept);
    expect(planSchema.safeParse(plan).success).toBe(true);
    expect(plan.scenes[0].narration).toBe(concept.summary);
    expect(plan.scenes[1].items.map((i) => i.detail)).toEqual(concept.keyFacts);
  });

  it("still has two scenes when a concept has no key facts", () => {
    expect(fallbackPlan({ ...concept, keyFacts: [] }).scenes).toHaveLength(2);
  });
});

describe("isVisualRequest", () => {
  it("spots requests to see it", () => {
    for (const t of [
      "Can you show me?",
      "explain it visually",
      "draw it",
      "can I see a diagram",
      "animate this",
      "a picture of the layers please",
    ])
      expect(isVisualRequest(t)).toBe(true);
  });
  it("ignores ordinary answers", () => {
    for (const t of [
      "Each layer serves the one above",
      "I don't know",
      "the physical layer",
      "the diagram shows seven layers",
      "it is visually like a stack",
    ])
      expect(isVisualRequest(t)).toBe(false);
  });
});
