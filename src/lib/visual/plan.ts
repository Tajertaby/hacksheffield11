// Visual explanations: a short animated whiteboard for one lecture idea, played scene by scene
// while Clueless narrates. This file holds the scene-plan shape Gemini must return, a check that
// tidies a plan before it is drawn, and an offline plan built from the lecture's own key facts.

import { z } from "zod";
import type { Concept } from "@/shared/contract";

/** How a scene arranges its boxes: a process, layers, side-by-side, a loop, or one idea in the middle. */
export const LAYOUTS = ["flow", "stack", "compare", "cycle", "focus"] as const;
/** One of the scene arrangements above. */
export type Layout = (typeof LAYOUTS)[number];

/** The plan Gemini returns: a title and a few scenes, each with narration, boxes and arrows. */
export const planSchema = z.object({
  title: z.string().min(1).max(80),
  scenes: z
    .array(
      z.object({
        narration: z.string().min(1).max(320),
        layout: z.enum(LAYOUTS),
        items: z
          .array(z.object({ label: z.string().min(1).max(48), detail: z.string().max(110).optional() }))
          .min(1)
          .max(6),
        arrows: z
          .array(
            z.object({
              from: z.number().int().min(0).max(5),
              to: z.number().int().min(0).max(5),
              label: z.string().max(28).optional(),
            }),
          )
          .max(8)
          .optional(),
        highlight: z.number().int().min(0).max(5).optional(),
      }),
    )
    .min(2)
    .max(6),
});

/** A whole visual explanation, ready to play. */
export type VisualPlan = z.infer<typeof planSchema>;
/** One scene of a plan. */
export type Scene = VisualPlan["scenes"][number];

/**
 * Make a plan safe to draw: arrows and highlights must point at boxes that exist, and a flow or
 * cycle without arrows gets the obvious ones (each step to the next, and round again for a cycle).
 */
export function tidyPlan(plan: VisualPlan): VisualPlan {
  return {
    title: plan.title.trim(),
    scenes: plan.scenes.map((s) => {
      const n = s.items.length;
      const inRange = (i: number) => i >= 0 && i < n;
      let arrows = (s.arrows ?? []).filter((a) => inRange(a.from) && inRange(a.to) && a.from !== a.to);
      if (!arrows.length && (s.layout === "flow" || s.layout === "cycle") && n > 1) {
        arrows = s.items.slice(0, -1).map((_, i) => ({ from: i, to: i + 1 }));
        if (s.layout === "cycle" && n > 2) arrows.push({ from: n - 1, to: 0 });
      }
      return {
        ...s,
        narration: s.narration.trim(),
        arrows,
        highlight: s.highlight !== undefined && inRange(s.highlight) ? s.highlight : undefined,
      };
    }),
  };
}

/** The first few words of a fact, as a box label. */
function shortLabel(text: string, words = 5) {
  const parts = text.replace(/[.;:]+$/, "").split(/\s+/);
  return parts.length <= words ? parts.join(" ") : parts.slice(0, words).join(" ") + "…";
}

/**
 * A plan built only from the lecture's own summary and key facts, for when Gemini is unavailable
 * (offline, no key, or an error). Plainer than a generated one, but never says anything the lecture
 * doesn't.
 */
export function fallbackPlan(concept: Concept): VisualPlan {
  const facts = concept.keyFacts.slice(0, 5);
  const scenes: Scene[] = [
    {
      layout: "focus",
      narration: concept.summary || concept.name,
      items: [{ label: shortLabel(concept.name, 6), detail: concept.summary.slice(0, 110) || undefined }],
      highlight: 0,
    },
  ];
  if (facts.length) {
    scenes.push({
      layout: facts.length > 1 ? "flow" : "focus",
      narration: `Here are the key points: ${facts.slice(0, 3).join(" ")}`.slice(0, 320),
      items: facts.map((f) => ({ label: shortLabel(f), detail: f.slice(0, 110) })),
    });
    scenes.push({
      layout: "focus",
      narration: `So, ${concept.name} in one picture: ${facts[0]}`.slice(0, 320),
      items: [{ label: shortLabel(concept.name, 6) }, ...facts.slice(0, 4).map((f) => ({ label: shortLabel(f, 4) }))],
      highlight: 0,
    });
  }
  return tidyPlan({ title: concept.name, scenes: scenes.length > 1 ? scenes : [...scenes, scenes[0]] });
}

/**
 * Whether a student's words ask to see the idea ("show me", "can you draw it", "explain it visually",
 * "a diagram of…"). Deliberately narrow: an explanation that merely mentions a diagram ("the diagram
 * shows seven layers") is an answer, not a request, and must still be graded.
 */
export function isVisualRequest(text: string): boolean {
  const t = text.trim();
  if (t.length > 120) return false;
  return (
    /\b(show me|draw (it|this|that|me)|sketch (it|this|that)|visuali[sz]e (it|this|that)|(explain|see) (it |this |that )?visually|animate (it|this|that))\b/i.test(
      t,
    ) ||
    /\b(a|an) (diagram|picture|drawing|visual|animation) (of|for|please)\b/i.test(t) ||
    /^(can|could) (i|you) (see|get|have) (a |an )?(diagram|picture|drawing|visual)/i.test(t)
  );
}
