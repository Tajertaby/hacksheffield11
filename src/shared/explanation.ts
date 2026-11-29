// "Explain it my way": an idea explained in the student's preferred style.

import { storageExample } from "./analogy";
import type { Concept, UserProfile } from "./contract";
/** Short, step-by-step or example-led, depending on the profile; the plain summary without one. */
export function explainConcept(concept: Concept, profile: UserProfile | null) {
  const facts = concept.keyFacts;
  if (!profile) return [concept.summary, ...facts].filter(Boolean).join(" ");
  const interest = profile.interests[0];
  if (profile.style === "short") return concept.summary || facts[0];
  if (profile.style === "step-by-step")
    return facts.length ? facts.map((f, i) => i + 1 + ". " + f).join("\n") : concept.summary;
  return [
    concept.summary,
    ...facts.slice(0, 2),
    storageExample(interest, concept.name) ?? `Try an example from ${interest}.`,
    `Which part of that example illustrates “${concept.name}”?`,
  ]
    .filter(Boolean)
    .join(" ");
}
